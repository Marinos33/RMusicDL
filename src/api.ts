import { Channel, invoke } from '@tauri-apps/api/core';
import { audioDir } from '@tauri-apps/api/path';
import { open } from '@tauri-apps/plugin-dialog';
import type { Playlist, PlaylistInfo, Progress, ToolsStatus } from './types';

export const getToolsStatus = () => invoke<ToolsStatus>('tools_status');

export const getPlaylists = () => invoke<Playlist[]>('get_playlists');

export const getPlaylistInfo = (url: string) =>
  invoke<PlaylistInfo>('get_playlist_info', { url });

export const addPlaylist = (playlist: {
  name: string;
  url: string;
  owner: string;
  extension: string;
  path: string;
}) => invoke<Playlist>('add_playlist', playlist);

export const updatePlaylist = (id: number, extension: string, path: string) =>
  invoke<Playlist>('update_playlist', { id, extension, path });

export const deletePlaylist = (id: number) =>
  invoke<void>('delete_playlist', { id });

export const downloadPlaylist = (
  id: number,
  onProgress: (progress: Progress) => void,
) =>
  invoke<{ playlist: Playlist; skipped: string | null }>('download_playlist', {
    id,
    onProgress: new Channel<Progress>(onProgress),
  });

/** Null when the person closes the dialog without choosing. */
export const chooseFolder = (defaultPath?: string) =>
  open({ directory: true, multiple: false, defaultPath });

export const musicFolder = () => audioDir().catch(() => './');
