import { afterEach, describe, expect, it, vi } from 'vitest';
import cropImage from '../utils/cropImage.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('cropImage', () => {
  it('draws the selected pixel area and exports a WebP blob', async () => {
    const blob = new Blob(['image'], { type: 'image/webp' });
    const context = { drawImage: vi.fn() };
    const canvas = {
      getContext: vi.fn(() => context),
      toBlob: vi.fn((callback, type, quality) => {
        expect(type).toBe('image/webp');
        expect(quality).toBe(0.92);
        callback(blob);
      }),
    };
    vi.spyOn(document, 'createElement').mockReturnValue(canvas);
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 100;
        naturalHeight = 80;
        set src(value) {
          this.onload();
        }
      },
    );

    await expect(cropImage('blob:source', { x: 10, y: 12, width: 30, height: 24 })).resolves.toBe(
      blob,
    );
    expect(canvas.width).toBe(30);
    expect(canvas.height).toBe(24);
    expect(context.drawImage).toHaveBeenCalledWith(
      expect.any(Object),
      10,
      12,
      30,
      24,
      0,
      0,
      30,
      24,
    );
  });

  it('rotates the source canvas before cropping', async () => {
    const rotatedContext = { translate: vi.fn(), rotate: vi.fn(), drawImage: vi.fn() };
    const croppedContext = { drawImage: vi.fn() };
    const rotatedCanvas = { getContext: vi.fn(() => rotatedContext) };
    const croppedCanvas = {
      getContext: vi.fn(() => croppedContext),
      toBlob: vi.fn((callback) => callback(new Blob(['rotated']))),
    };
    vi.spyOn(document, 'createElement')
      .mockReturnValueOnce(rotatedCanvas)
      .mockReturnValueOnce(croppedCanvas);
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 20;
        naturalHeight = 10;
        set src(value) {
          this.onload();
        }
      },
    );

    await cropImage('blob:source', { x: 1, y: 2, width: 4, height: 5 }, { rotation: 90 });

    expect(rotatedCanvas.width).toBe(10);
    expect(rotatedCanvas.height).toBe(20);
    expect(rotatedContext.rotate).toHaveBeenCalledWith(Math.PI / 2);
    expect(croppedContext.drawImage).toHaveBeenCalledWith(rotatedCanvas, 1, 2, 4, 5, 0, 0, 4, 5);
  });

  it('rejects when the source image cannot be loaded', async () => {
    vi.stubGlobal(
      'Image',
      class {
        set src(value) {
          this.onerror(new Event('error'));
        }
      },
    );

    await expect(cropImage('broken:image', { x: 0, y: 0, width: 10, height: 10 })).rejects.toThrow(
      'cropImage.loadFailed',
    );
  });
});
