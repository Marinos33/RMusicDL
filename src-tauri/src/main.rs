// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod library;
mod ytdlp;

use library::{Library, Playlist};
use serde::Serialize;
use std::sync::Mutex;
use tauri::ipc::Channel;
use tauri::{Manager, State};
use ytdlp::{PlaylistInfo, Progress, Tools};

/// yt-dlp and FFmpeg are fetched in the background after the window opens.
#[derive(Default)]
struct ToolsState(Mutex<Option<Result<Tools, String>>>);

impl ToolsState {
    fn get(&self) -> Result<Tools, String> {
        self.0
            .lock()
            .unwrap()
            .clone()
            .unwrap_or_else(|| Err("yt-dlp and FFmpeg are still being downloaded.".into()))
    }
}

#[derive(Serialize)]
#[serde(tag = "state", content = "error", rename_all = "lowercase")]
enum ToolsStatus {
    Installing,
    Ready,
    Failed(String),
}

#[derive(Serialize)]
struct DownloadResult {
    playlist: Playlist,
    skipped: Option<String>,
}

type CommandResult<T> = Result<T, String>;

fn db_error(error: sqlx::Error) -> String {
    format!("The library could not be read or saved: {error}")
}

#[tauri::command]
fn tools_status(tools: State<'_, ToolsState>) -> ToolsStatus {
    match &*tools.0.lock().unwrap() {
        None => ToolsStatus::Installing,
        Some(Ok(_)) => ToolsStatus::Ready,
        Some(Err(error)) => ToolsStatus::Failed(error.clone()),
    }
}

#[tauri::command]
async fn get_playlist_info(
    tools: State<'_, ToolsState>,
    url: String,
) -> CommandResult<PlaylistInfo> {
    ytdlp::playlist_info(&tools.get()?, &url).await
}

#[tauri::command]
async fn download_playlist(
    tools: State<'_, ToolsState>,
    library: State<'_, Library>,
    id: i64,
    on_progress: Channel<Progress>,
) -> CommandResult<DownloadResult> {
    let tools = tools.get()?;
    let p = library.get(id).await.map_err(db_error)?;
    let skipped = ytdlp::download(
        &tools,
        &p.url,
        &p.output_extension,
        &p.output_path,
        &p.playlist_name,
        |progress| {
            let _ = on_progress.send(progress);
        },
    )
    .await?;
    let playlist = library.mark_updated(id).await.map_err(db_error)?;
    Ok(DownloadResult { playlist, skipped })
}

#[tauri::command]
async fn get_playlists(library: State<'_, Library>) -> CommandResult<Vec<Playlist>> {
    library.all().await.map_err(db_error)
}

#[tauri::command]
async fn add_playlist(
    library: State<'_, Library>,
    url: String,
    owner: String,
    name: String,
    extension: String,
    path: String,
) -> CommandResult<Playlist> {
    library
        .add(&url, &owner, &name, &extension, &path)
        .await
        .map_err(db_error)
}

#[tauri::command]
async fn update_playlist(
    library: State<'_, Library>,
    id: i64,
    extension: String,
    path: String,
) -> CommandResult<Playlist> {
    library
        .update_settings(id, &extension, &path)
        .await
        .map_err(db_error)
}

#[tauri::command]
async fn delete_playlist(library: State<'_, Library>, id: i64) -> CommandResult<()> {
    library.remove(id).await.map_err(db_error)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(ToolsState::default())
        .setup(|app| {
            let library = tauri::async_runtime::block_on(Library::open("./rmusicdl.db"))?;
            app.manage(library);

            let handle = app.handle().clone();
            let folder = std::env::current_dir()?;
            tauri::async_runtime::spawn(async move {
                let result = ytdlp::install(folder).await;
                *handle.state::<ToolsState>().0.lock().unwrap() = Some(result);
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            tools_status,
            get_playlist_info,
            download_playlist,
            get_playlists,
            add_playlist,
            update_playlist,
            delete_playlist
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
