const LOSSLESS = ['flac', 'wav'];

export const isLossless = (format: string) => LOSSLESS.includes(format);

const option = (value: string) => ({ value, label: value });

export const formatOptions = [
  {
    label: 'Compressed, smaller files',
    options: ['mp3', 'm4a', 'aac', 'opus', 'ogg'].map(option),
  },
  { label: 'Lossless, larger files', options: LOSSLESS.map(option) },
];
