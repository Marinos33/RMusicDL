export type Playlist = {
  id: number;
  url: string;
  owner: string;
  playlistName: string;
  lastUpdate: string;
  outputExtension: string;
  outputPath: string;
};

export type PlaylistInfo = {
  title: string;
  author: string;
  thumbnail: string | null;
  tracks: number;
};

export type Progress = { track: number; total: number };

export type ToolsStatus =
  | { state: 'installing' }
  | { state: 'ready' }
  | { state: 'failed'; error: string };

export type Download =
  | { state: 'waiting' }
  | { state: 'running'; progress?: Progress }
  // the last attempt, kept on the playlist until the next one
  | { state: 'failed'; reason: string }
  | { state: 'incomplete'; reason: string };
