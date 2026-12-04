import imageCompression from 'browser-image-compression';
import workerUrl from 'browser-image-compression/dist/browser-image-compression.js?url';
import { ENABLE_IMAGE_COMPRESSION } from '../config.js';

export async function compressImage(file) {
  const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
  if (!ENABLE_IMAGE_COMPRESSION || isGif) return file;

  return imageCompression(file, {
    maxSizeMB: 2,
    maxWidthOrHeight: 1920,
    useWebWorker: true,
    libURL: workerUrl,
  });
}
