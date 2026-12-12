import { useEffect, useState } from 'react';
import {
  DeleteOutlined,
  DownloadOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { App as AntApp, Button, Checkbox, Select } from 'antd';
import * as api from './api';
import AddPlaylistDialog from './components/AddPlaylistDialog';
import EditDrawer from './components/EditDrawer';
import Spine from './components/Spine';
import {
  download,
  isBusy,
  playlistRemoved,
  playlistsLoaded,
  useAppDispatch,
  useAppSelector,
} from './store';
import type { Playlist, ToolsStatus } from './types';

const sorters = {
  name: (a: Playlist, b: Playlist) =>
    a.playlistName.localeCompare(b.playlistName),
  owner: (a: Playlist, b: Playlist) => a.owner.localeCompare(b.owner),
  updated: (a: Playlist, b: Playlist) =>
    Date.parse(b.lastUpdate) - Date.parse(a.lastUpdate),
};

const count = (n: number) => `${n} ${n === 1 ? 'playlist' : 'playlists'}`;

const App = () => {
  const { modal, message } = AntApp.useApp();
  const dispatch = useAppDispatch();
  const playlists = useAppSelector((state) => state.playlists);
  const downloads = useAppSelector((state) => state.downloads);
  const [loaded, setLoaded] = useState(false);
  const [tools, setTools] = useState<ToolsStatus>({ state: 'installing' });
  const [sort, setSort] = useState<keyof typeof sorters>('name');
  const [selected, setSelected] = useState<number[]>([]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  // kept after closing, so the drawer is not emptied while it slides out
  const [editedId, setEditedId] = useState<number | null>(null);

  useEffect(() => {
    api
      .getPlaylists()
      .then((all) => {
        dispatch(playlistsLoaded(all));
        setLoaded(true);
      })
      .catch((error) => message.error(String(error)));
  }, [dispatch, message]);

  useEffect(() => {
    if (tools.state !== 'installing') return;
    const check = () => {
      api
        .getToolsStatus()
        .then((next) => {
          if (next.state !== 'installing') setTools(next);
        })
        .catch(() => undefined);
    };
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, [tools.state]);

  const ready = tools.state === 'ready';
  const sorted = [...playlists].sort(sorters[sort]);

  const remove = (ids: number[]) => {
    const single = ids.length === 1;
    const name = playlists.find((p) => p.id === ids[0])?.playlistName;
    modal.confirm({
      title: single ? `Remove “${name}”?` : `Remove ${count(ids.length)}?`,
      content: `RMusicDL stops tracking ${single ? 'it' : 'them'}. The music already downloaded stays on your disk.`,
      icon: null,
      okText: 'Remove',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          for (const id of ids) {
            await api.deletePlaylist(id);
            dispatch(playlistRemoved(id));
          }
        } catch (error) {
          message.error(String(error));
        }
        setSelected((all) => all.filter((id) => !ids.includes(id)));
      },
    });
  };

  const addButton = (
    <Button
      className="add"
      icon={<PlusOutlined />}
      disabled={!ready}
      onClick={() => setAdding(true)}
    >
      Add playlist
    </Button>
  );

  return (
    <div className="app">
      <header className="topbar">
        <img className="logo" src="/logo.svg" alt="" />
        <h1>RMusicDL</h1>
        {playlists.length > 0 && addButton}
      </header>

      {tools.state === 'installing' && (
        <p className="notice" role="status">
          Getting yt-dlp and FFmpeg ready. The first start can take a few
          minutes.
        </p>
      )}
      {tools.state === 'failed' && (
        <p className="notice notice-error" role="alert">
          {tools.error} Check your connection, then restart RMusicDL.
        </p>
      )}

      {playlists.length > 0 && (
        <div className="toolbar">
          <Checkbox
            checked={selected.length === playlists.length}
            indeterminate={
              selected.length > 0 && selected.length < playlists.length
            }
            onChange={(e) =>
              setSelected(e.target.checked ? playlists.map((p) => p.id) : [])
            }
          >
            {selected.length > 0
              ? `${selected.length} selected`
              : count(playlists.length)}
          </Checkbox>
          {selected.length > 0 ? (
            <div className="toolbar-actions">
              <Button
                ghost
                icon={<DownloadOutlined />}
                disabled={!ready}
                onClick={() => {
                  dispatch(download(selected));
                  setSelected([]);
                }}
              >
                Download
              </Button>
              <Button
                ghost
                icon={<DeleteOutlined />}
                disabled={selected.some((id) => isBusy(downloads[id]))}
                onClick={() => remove(selected)}
              >
                Remove
              </Button>
            </div>
          ) : (
            <Select
              className="sort"
              aria-label="Sort playlists"
              variant="borderless"
              value={sort}
              onChange={setSort}
              popupMatchSelectWidth={false}
              options={[
                { value: 'name', label: 'Sort by name' },
                { value: 'owner', label: 'Sort by owner' },
                { value: 'updated', label: 'Last updated first' },
              ]}
            />
          )}
        </div>
      )}

      <main>
        {loaded && playlists.length === 0 && (
          <div className="empty">
            <h2>Your rack is empty</h2>
            <p>
              Add a YouTube playlist to keep a copy of its music on your disk.
              Download it again later to get only the new tracks.
            </p>
            {addButton}
          </div>
        )}
        {playlists.length > 0 && (
          <ul className="rack">
            {sorted.map((playlist) => (
              <Spine
                key={playlist.id}
                playlist={playlist}
                download={downloads[playlist.id]}
                ready={ready}
                selected={selected.includes(playlist.id)}
                onSelect={(on) =>
                  setSelected((ids) =>
                    on
                      ? [...ids, playlist.id]
                      : ids.filter((id) => id !== playlist.id),
                  )
                }
                onDownload={() => dispatch(download([playlist.id]))}
                onEdit={() => {
                  setEditedId(playlist.id);
                  setEditing(true);
                }}
                onRemove={() => remove([playlist.id])}
              />
            ))}
          </ul>
        )}
      </main>

      <AddPlaylistDialog open={adding} onClose={() => setAdding(false)} />
      <EditDrawer
        open={editing}
        playlist={playlists.find((p) => p.id === editedId)}
        onClose={() => setEditing(false)}
      />
    </div>
  );
};

export default App;
