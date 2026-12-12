//! Everything that talks to yt-dlp and FFmpeg.

use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::process::Command;

#[derive(Clone, Debug)]
pub struct Tools {
    pub ytdlp: PathBuf,
    pub ffmpeg: PathBuf,
}

#[derive(Serialize, Debug)]
pub struct PlaylistInfo {
    pub title: String,
    pub author: String,
    pub thumbnail: Option<String>,
    pub tracks: usize,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Progress {
    pub track: u32,
    pub total: u32,
}

/// Fetch yt-dlp (always the latest, sites break old versions) and FFmpeg (once).
pub async fn install(folder: PathBuf) -> Result<Tools, String> {
    let ytdlp = match youtube_dl::download_yt_dlp(&folder).await {
        Ok(path) => path,
        Err(error) => {
            // offline or rate limited: the copy from a previous start still works
            let existing = folder.join(if cfg!(windows) { "yt-dlp.exe" } else { "yt-dlp" });
            if !existing.exists() {
                return Err(format!("yt-dlp could not be downloaded: {error}"));
            }
            existing
        }
    };

    let ffmpeg = folder.join(if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" });
    if !ffmpeg.exists() {
        let target = folder.clone();
        tokio::task::spawn_blocking(move || {
            use ffmpeg_sidecar::download::*;
            let archive = download_ffmpeg_package(ffmpeg_download_url()?, &target)?;
            unpack_ffmpeg(&archive, &target)
        })
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| format!("FFmpeg could not be downloaded: {e}"))?;
    }

    Ok(Tools { ytdlp, ffmpeg })
}

fn command(tools: &Tools) -> Command {
    let mut command = Command::new(&tools.ytdlp);
    command
        .args(["--encoding", "utf-8"])
        // YouTube needs a JavaScript runtime: yt-dlp looks for deno, accept node too
        .args(["--js-runtimes", "node"])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    command
}

fn last_error(stderr: &str) -> Option<String> {
    stderr
        .lines()
        .rev()
        .find_map(|line| line.strip_prefix("ERROR: "))
        .map(str::to_owned)
}

pub async fn playlist_info(tools: &Tools, url: &str) -> Result<PlaylistInfo, String> {
    let output = command(tools)
        .args(["--ignore-errors", "--flat-playlist", "--yes-playlist", "-J", "--", url])
        .output()
        .await
        .map_err(|e| format!("yt-dlp could not start: {e}"))?;

    let json: Value = serde_json::from_slice(&output.stdout).unwrap_or(Value::Null);
    if json.is_null() {
        return Err(last_error(&String::from_utf8_lossy(&output.stderr))
            .unwrap_or_else(|| "No playlist was found at this link.".into()));
    }
    parse_info(&json)
}

fn parse_info(json: &Value) -> Result<PlaylistInfo, String> {
    if json["_type"] != "playlist" {
        return Err("This link leads to a single video. Paste the link of a playlist.".into());
    }
    let text = |key: &str| json[key].as_str().filter(|s| !s.is_empty()).map(str::to_owned);
    Ok(PlaylistInfo {
        title: text("title").ok_or("This playlist has no title, so it cannot be saved.")?,
        author: text("uploader")
            .or_else(|| text("channel"))
            .unwrap_or_else(|| "Unknown".into()),
        // thumbnails are listed from the smallest to the largest
        thumbnail: json["thumbnails"]
            .as_array()
            .and_then(|all| all.last())
            .and_then(|last| last["url"].as_str())
            .map(str::to_owned),
        tracks: json["entries"].as_array().map_or(0, Vec::len),
    })
}

/// Make a playlist name usable as a folder name on Windows.
fn folder_name(name: &str) -> String {
    let clean: String = name
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect();
    let clean = clean.trim().trim_end_matches(['.', ' ']);
    if clean.is_empty() { "playlist".into() } else { clean.into() }
}

fn parse_progress(line: &str) -> Option<Progress> {
    let rest = line.trim().strip_prefix("[download] Downloading item ")?;
    let (track, total) = rest.split_once(" of ")?;
    Some(Progress { track: track.parse().ok()?, total: total.parse().ok()? })
}

fn download_args(tools: &Tools, url: &str, format: &str, path: &str, name: &str) -> Vec<String> {
    let folder = Path::new(path).join(folder_name(name));
    let folder = folder.to_string_lossy();
    // yt-dlp splits this option like a shell would, so quotes must not reach it
    let album = name.replace(['"', '\'', '\\'], "").replace(' ', "_");
    let mut args: Vec<String> = vec![
        "--ignore-errors".into(),
        "--yes-playlist".into(),
        "--newline".into(),
        "--output".into(),
        format!("{}/%(title)s - %(uploader)s.%(ext)s", folder.replace('%', "%%")),
        "--format".into(),
        "bestaudio/best".into(),
        format!("--download-archive={folder}/history.txt"),
        format!("--ffmpeg-location={}", tools.ffmpeg.display()),
        "--extract-audio".into(),
        // yt-dlp names the codec, the app names the file type
        format!("--audio-format={}", if format == "ogg" { "vorbis" } else { format }),
        "--add-metadata".into(),
        "--postprocessor-args".into(),
        format!("-metadata album={album}"),
    ];
    // these two containers cannot hold a cover, yt-dlp would report every track as failed
    if !matches!(format, "wav" | "aac") {
        args.push("--embed-thumbnail".into());
    }
    args.push("--".into());
    args.push(url.into());
    args
}

/// Download what is new in a playlist. `Ok(Some(reason))` means some tracks were skipped.
pub async fn download(
    tools: &Tools,
    url: &str,
    format: &str,
    path: &str,
    name: &str,
    mut on_progress: impl FnMut(Progress),
) -> Result<Option<String>, String> {
    std::fs::create_dir_all(Path::new(path).join(folder_name(name)))
        .map_err(|e| format!("The folder {path} cannot be used: {e}"))?;

    let mut child = command(tools)
        .args(download_args(tools, url, format, path, name))
        .spawn()
        .map_err(|e| format!("yt-dlp could not start: {e}"))?;

    // both pipes are read at the same time: a full stderr would freeze yt-dlp on long playlists
    let mut stderr = child.stderr.take().unwrap();
    let errors = tokio::spawn(async move {
        let mut buffer = Vec::new();
        let _ = stderr.read_to_end(&mut buffer).await;
        String::from_utf8_lossy(&buffer).into_owned()
    });

    let mut stdout = BufReader::new(child.stdout.take().unwrap());
    let mut line = Vec::new();
    let mut total = 0;
    while stdout.read_until(b'\n', &mut line).await.map_err(|e| e.to_string())? > 0 {
        if let Some(progress) = parse_progress(&String::from_utf8_lossy(&line)) {
            total = progress.total;
            on_progress(progress);
        }
        line.clear();
    }

    let status = child.wait().await.map_err(|e| e.to_string())?;
    let errors = errors.await.unwrap_or_default();
    if status.success() {
        return Ok(None);
    }
    let failed = errors.lines().filter(|l| l.starts_with("ERROR: ")).count();
    let reason = last_error(&errors).unwrap_or_else(|| format!("yt-dlp stopped ({status})."));
    if failed < total as usize { Ok(Some(reason)) } else { Err(reason) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn folder_names_are_valid_on_windows() {
        assert_eq!(folder_name("AC/DC: Live?"), "AC_DC_ Live_");
        assert_eq!(folder_name("Vol. 1..."), "Vol. 1");
        assert_eq!(folder_name("Alive 2007 (Full Album)"), "Alive 2007 (Full Album)");
        assert_eq!(folder_name(".."), "playlist");
    }

    #[test]
    fn progress_lines_are_read() {
        assert_eq!(
            parse_progress("[download] Downloading item 3 of 12\r\n"),
            Some(Progress { track: 3, total: 12 })
        );
        assert_eq!(parse_progress("[download]  42.0% of 3.2MiB"), None);
    }

    #[test]
    fn incomplete_playlists_do_not_crash() {
        let info = parse_info(&json!({"_type": "playlist", "title": "T", "uploader": null})).unwrap();
        assert_eq!((info.author.as_str(), info.thumbnail, info.tracks), ("Unknown", None, 0));
        assert!(parse_info(&json!({"_type": "video", "title": "T"})).is_err());
    }

    #[test]
    fn risky_names_stay_out_of_the_arguments() {
        let tools = Tools { ytdlp: "y".into(), ffmpeg: "f".into() };
        let args = download_args(&tools, "u", "ogg", "out", "100% \"Rock 'n' Roll\"");
        assert!(args.contains(&"--audio-format=vorbis".to_string()));
        assert!(args.contains(&"-metadata album=100%_Rock_n_Roll".to_string()));
        assert!(args.iter().any(|a| a.contains("100%% _Rock 'n' Roll_")));
        assert!(!download_args(&tools, "u", "wav", "o", "n").contains(&"--embed-thumbnail".into()));
    }
}
