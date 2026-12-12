import {
  DeleteOutlined,
  DownloadOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Button, Checkbox, Tooltip } from 'antd';
import { isLossless } from '../formats';
import { isBusy } from '../store';
import type { Download, Playlist } from '../types';
import Reels from './Reels';

type Props = {
  playlist: Playlist;
  download?: Download;
  ready: boolean;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  onDownload: () => void;
  onEdit: () => void;
  onRemove: () => void;
};

const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'short' });
const exact = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'full',
  timeStyle: 'short',
});

const status = (download: Download | undefined) => {
  switch (download?.state) {
    case 'waiting':
      return 'Waiting for its turn';
    case 'running':
      return download.progress
        ? `Track ${download.progress.track} of ${download.progress.total}`
        : 'Reading the playlist';
    case 'failed':
      return `Download failed: ${download.reason}`;
    case 'incomplete':
      return `Some tracks were skipped: ${download.reason}`;
  }
};

/** One playlist, drawn as the spine of a cassette case. */
const Spine = ({
  playlist,
  download,
  ready,
  selected,
  onSelect,
  onDownload,
  onEdit,
  onRemove,
}: Props) => {
  const name = playlist.playlistName;
  const busy = isBusy(download);
  const text = status(download);
  const updated = new Date(playlist.lastUpdate);

  return (
    <li className="slot">
      <Checkbox
        checked={selected}
        onChange={(e) => onSelect(e.target.checked)}
        aria-label={`Select ${name}`}
      />
      <article className="spine">
        <div
          className={
            isLossless(playlist.outputExtension) ? 'band band-lossless' : 'band'
          }
        >
          {download?.state === 'running' ? (
            <Reels progress={download.progress} />
          ) : (
            playlist.outputExtension
          )}
        </div>
        <div className="label">
          <h2 title={name}>{name}</h2>
          {text ? (
            <p
              className={busy ? 'status' : 'status status-problem'}
              role="status"
              title={text}
            >
              {text}
            </p>
          ) : (
            <p>{playlist.owner}</p>
          )}
        </div>
        <div className="where">
          <p title={playlist.outputPath}>{playlist.outputPath}</p>
          <p title={exact.format(updated)}>Updated {day.format(updated)}</p>
        </div>
        <div className="actions">
          <Button
            icon={<DownloadOutlined />}
            onClick={onDownload}
            disabled={!ready || busy}
          >
            Download
          </Button>
          <Tooltip title="Edit">
            <Button
              type="text"
              icon={<SettingOutlined />}
              aria-label={`Edit ${name}`}
              onClick={onEdit}
            />
          </Tooltip>
          <Tooltip title="Remove">
            <Button
              type="text"
              icon={<DeleteOutlined />}
              aria-label={`Remove ${name}`}
              disabled={busy}
              onClick={onRemove}
            />
          </Tooltip>
        </div>
      </article>
    </li>
  );
};

export default Spine;
