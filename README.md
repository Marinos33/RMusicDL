# RMusicDL

[![Download RMusicDL](https://a.fsdn.com/con/app/sf-download-button)](https://sourceforge.net/projects/rmusicdl/files/latest/download)

A desktop application that allows you to save your favorite playlists online and download all the content they contain. You can even choose in which audio format you want your music and where to download it. In addition, the content of the playlists will be updated and existing content will not be re-downloaded.

## How it works

This is the main screen. Each playlist is a spine in the rack: the band on the left shows the audio format (yellow for lossless formats, purple for compressed ones).
![The list of saved playlists](doc/images/Tuto/main.png)

Click **Add playlist** and paste the link of a YouTube playlist. Once the playlist is found, choose the folder and the format, then confirm.
![Adding a playlist](doc/images/Tuto/add.png)

Click **Download** to get the music. The spine shows which track is being downloaded. Download the playlist again later to get only the new tracks. If something goes wrong, the reason is displayed on the spine.
![A download in progress](doc/images/Tuto/download.png)

The gear opens the settings of a playlist, where you can change its folder and format.
![Editing a playlist](doc/images/Tuto/edit.png)

The bin removes a playlist from the app, the music already downloaded stays on your disk. Check several playlists to download or remove them together.

## Purpose

This app was designed to download playlists from Youtube. Nontheless, it can technically download music from other web site as it uses yt-dlp to download the contents which support a lot of websites (list of all supported websites [here](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md)), but I don't know what will be the behavior with those.

## Issues

If you find any bugs or have any request about an enhancement for the software don't hesitate to add in the Issues tab and I will be glad to try to answer your request.

Good to know:

- the first launch may take a few minutes, because the app has to download FFmpeg.
- YouTube is progressively requiring a JavaScript runtime. If downloads fail or the quality is low, install [Deno](https://deno.com) or [Node.js](https://nodejs.org).

## Development

You need Node.js, Yarn, Rust and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
yarn install
yarn tauri dev     # run the app
yarn tauri build   # create the installers
cd src-tauri && cargo test
```

### Release

1. Set the new version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, then merge it into `main`.
2. Tag that commit and push the tag: `git tag v3.0.0`, then `git push origin v3.0.0`.
3. The [Release workflow](.github/workflows/release.yml) builds the installers and creates a draft release. Check it, then publish it on GitHub.

## Contribution

Any help is appreciated.
