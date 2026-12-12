import {
  configureStore,
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import * as api from './api';
import type { Download, Playlist, Progress } from './types';

interface State {
  playlists: Playlist[];
  downloads: Record<number, Download | undefined>;
}

const initialState: State = { playlists: [], downloads: {} };

const library = createSlice({
  name: 'library',
  initialState,
  reducers: {
    playlistsLoaded: (state, { payload }: PayloadAction<Playlist[]>) => {
      state.playlists = payload;
    },
    playlistAdded: (state, { payload }: PayloadAction<Playlist>) => {
      state.playlists.push(payload);
    },
    playlistChanged: (state, { payload }: PayloadAction<Playlist>) => {
      state.playlists = state.playlists.map((p) =>
        p.id === payload.id ? payload : p,
      );
    },
    playlistRemoved: (state, { payload }: PayloadAction<number>) => {
      state.playlists = state.playlists.filter((p) => p.id !== payload);
      delete state.downloads[payload];
    },
    downloadChanged: (
      state,
      { payload }: PayloadAction<{ id: number; download?: Download }>,
    ) => {
      state.downloads[payload.id] = payload.download;
    },
  },
});

export const {
  playlistsLoaded,
  playlistAdded,
  playlistChanged,
  playlistRemoved,
  downloadChanged,
} = library.actions;

export const isBusy = (download?: Download) =>
  download?.state === 'waiting' || download?.state === 'running';

/** Downloads the given playlists one after the other. */
export const download = createAsyncThunk<void, number[], { state: State }>(
  'library/download',
  async (ids, { dispatch, getState }) => {
    const queue = ids.filter((id) => !isBusy(getState().downloads[id]));
    const set = (id: number, download?: Download) =>
      dispatch(downloadChanged({ id, download }));

    queue.forEach((id) => set(id, { state: 'waiting' }));
    for (const id of queue) {
      set(id, { state: 'running' });
      try {
        const { playlist, skipped } = await api.downloadPlaylist(
          id,
          (progress: Progress) => set(id, { state: 'running', progress }),
        );
        dispatch(playlistChanged(playlist));
        set(id, skipped ? { state: 'incomplete', reason: skipped } : undefined);
      } catch (error) {
        set(id, { state: 'failed', reason: String(error) });
      }
    }
  },
);

export const store = configureStore({ reducer: library.reducer });

export const useAppDispatch = useDispatch.withTypes<typeof store.dispatch>();
export const useAppSelector = useSelector.withTypes<State>();
