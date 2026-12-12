import { useEffect, useState } from 'react';
import { Form, Input, Modal } from 'antd';
import * as api from '../api';
import { playlistAdded, useAppDispatch } from '../store';
import type { PlaylistInfo } from '../types';
import SettingsFields, { type Settings } from './SettingsFields';

const LOOKUP_DELAY_MS = 500;
const YOUTUBE_LINK =
  /^(https?:\/\/)?((www|music|m)\.)?(youtube\.com|youtu\.?be)\/.+$/;

type Lookup = { url: string; info?: PlaylistInfo; error?: string };

type Props = { open: boolean; onClose: () => void };

const AddPlaylistDialog = ({ open, onClose }: Props) => {
  const dispatch = useAppDispatch();
  const [form] = Form.useForm<Settings>();
  const [url, setUrl] = useState('');
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [error, setError] = useState<string | null>(null);

  const link = url.trim();
  const valid = YOUTUBE_LINK.test(link);
  // an answer only counts for the link it was asked for
  const current = lookup?.url === link ? lookup : null;
  const info = current?.info;

  useEffect(() => {
    if (!open || !valid) return;
    let stale = false;
    const timer = setTimeout(async () => {
      let result: Lookup;
      try {
        result = { url: link, info: await api.getPlaylistInfo(link) };
      } catch (reason) {
        result = { url: link, error: String(reason) };
      }
      if (!stale) setLookup(result);
    }, LOOKUP_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [open, valid, link]);

  useEffect(() => {
    if (!open) return;
    api.musicFolder().then((path) => {
      if (!form.getFieldValue('path')) form.setFieldValue('path', path);
    });
  }, [open, form]);

  const close = () => {
    setUrl('');
    setLookup(null);
    setError(null);
    onClose();
  };

  const save = async ({ path, format }: Settings) => {
    if (!info) return;
    try {
      const playlist = await api.addPlaylist({
        name: info.title,
        url: link,
        owner: info.author,
        extension: format,
        path,
      });
      dispatch(playlistAdded(playlist));
      close();
    } catch (reason) {
      setError(String(reason));
    }
  };

  const problem =
    error ??
    current?.error ??
    (link && !valid ? 'This is not a YouTube link.' : undefined);

  return (
    <Modal
      title="Add playlist"
      open={open}
      onCancel={close}
      onOk={form.submit}
      okText="Add playlist"
      okButtonProps={{ disabled: !info }}
      mask={{ closable: false }}
      centered
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        autoComplete="off"
        initialValues={{ format: 'mp3' }}
        onFinish={save}
      >
        <Form.Item
          label="Playlist link"
          htmlFor="playlist-link"
          validateStatus={problem ? 'error' : undefined}
          help={problem}
        >
          <Input
            id="playlist-link"
            autoFocus
            value={url}
            placeholder="https://www.youtube.com/playlist?list=…"
            onChange={(e) => {
              setUrl(e.target.value);
              setError(null);
            }}
          />
        </Form.Item>
        {valid && !problem && (
          <div className="found" role="status">
            {info ? (
              <>
                {info.thumbnail && <img src={info.thumbnail} alt="" />}
                <div>
                  <h3>{info.title}</h3>
                  <p>{info.author}</p>
                  <p>
                    {info.tracks} {info.tracks === 1 ? 'track' : 'tracks'}
                  </p>
                </div>
              </>
            ) : (
              <p>Looking up the playlist…</p>
            )}
          </div>
        )}
        <SettingsFields />
      </Form>
    </Modal>
  );
};

export default AddPlaylistDialog;
