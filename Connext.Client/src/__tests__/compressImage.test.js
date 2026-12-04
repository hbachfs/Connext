import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('browser-image-compression', () => ({ default: vi.fn() }));

import imageCompression from 'browser-image-compression';
import { compressImage } from '../utils/compressImage.js';

describe('image compression', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('leaves GIF files unchanged', async () => {
    const gif = new File(['gif'], 'animation.gif', { type: 'image/gif' });

    await expect(compressImage(gif)).resolves.toBe(gif);
    expect(imageCompression).not.toHaveBeenCalled();
  });

  it('compresses other supported images in the bundled web worker', async () => {
    const image = new File(['image'], 'photo.webp', { type: 'image/webp' });
    const compressed = new File(['small'], 'photo.webp', { type: 'image/webp' });
    imageCompression.mockResolvedValue(compressed);

    await expect(compressImage(image)).resolves.toBe(compressed);
    expect(imageCompression).toHaveBeenCalledWith(
      image,
      expect.objectContaining({
        maxSizeMB: 2,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
        libURL: expect.any(String),
      }),
    );
  });
});
