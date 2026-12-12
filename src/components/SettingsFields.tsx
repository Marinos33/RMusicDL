import { FolderOpenOutlined } from '@ant-design/icons';
import { Button, Form, Input, Select, Space } from 'antd';
import { chooseFolder } from '../api';
import { formatOptions } from '../formats';

export type Settings = { path: string; format: string };

/** Folder and format, shared by the add and edit forms. */
const SettingsFields = () => {
  const form = Form.useFormInstance();

  const browse = async () => {
    const folder = await chooseFolder(form.getFieldValue('path'));
    if (folder) form.setFieldValue('path', folder);
  };

  return (
    <>
      <Form.Item label="Save in">
        <Space.Compact block>
          <Form.Item
            name="path"
            noStyle
            rules={[{ required: true, message: 'Choose a folder.' }]}
          >
            <Input aria-label="Save in" />
          </Form.Item>
          <Button icon={<FolderOpenOutlined />} onClick={browse}>
            Browse
          </Button>
        </Space.Compact>
      </Form.Item>
      <Form.Item label="Format" name="format">
        <Select options={formatOptions} />
      </Form.Item>
    </>
  );
};

export default SettingsFields;
