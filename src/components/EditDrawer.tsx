import { App as AntApp, Button, Drawer, Form, Typography } from 'antd';
import { updatePlaylist } from '../api';
import { playlistChanged, useAppDispatch } from '../store';
import type { Playlist } from '../types';
import SettingsFields, { type Settings } from './SettingsFields';

type Props = { open: boolean; playlist?: Playlist; onClose: () => void };

const EditDrawer = ({ open, playlist, onClose }: Props) => {
  const { message } = AntApp.useApp();
  const dispatch = useAppDispatch();

  const save = async ({ path, format }: Settings) => {
    if (!playlist) return;
    try {
      dispatch(
        playlistChanged(await updatePlaylist(playlist.id, format, path)),
      );
      onClose();
    } catch (error) {
      message.error(String(error));
    }
  };

  return (
    <Drawer title="Edit playlist" open={open} onClose={onClose} destroyOnHidden>
      {playlist && (
        <Form
          key={playlist.id}
          layout="vertical"
          requiredMark={false}
          autoComplete="off"
          initialValues={{
            path: playlist.outputPath,
            format: playlist.outputExtension,
          }}
          onFinish={save}
        >
          <h3 className="edited-name">{playlist.playlistName}</h3>
          <Form.Item label="Playlist link">
            <Typography.Text copyable className="edited-link">
              {playlist.url}
            </Typography.Text>
          </Form.Item>
          <SettingsFields />
          <p className="hint">
            Music already downloaded stays where it is, in its current format.
          </p>
          <Button type="primary" htmlType="submit">
            Save changes
          </Button>
        </Form>
      )}
    </Drawer>
  );
};

export default EditDrawer;
