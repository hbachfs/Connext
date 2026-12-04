import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

const media = vi.hoisted(() => ({
  acquire: vi.fn().mockResolvedValue('blob:authenticated-image'),
  release: vi.fn(),
}));

vi.mock('../api/mediaApi', () => ({
  acquireConversationFileUrl: media.acquire,
  releaseConversationFileUrl: media.release,
}));

vi.mock('yet-another-react-lightbox', () => ({
  default: ({ slides, open, close }) => (
    <div data-testid="lightbox" data-open={open}>
      {slides.map((slide) => (
        <img key={slide.src} src={slide.src} alt={slide.alt} />
      ))}
      <button type="button" onClick={close}>
        close
      </button>
    </div>
  ),
}));

vi.mock('yet-another-react-lightbox/plugins/counter', () => ({ default: () => {} }));
vi.mock('yet-another-react-lightbox/plugins/download', () => ({ default: () => {} }));
vi.mock('yet-another-react-lightbox/plugins/zoom', () => ({ default: () => {} }));

import ImageViewer from '../components/chat/ImageViewer.jsx';

describe('authenticated image viewer', () => {
  afterEach(() => {
    cleanup();
    media.acquire.mockClear();
    media.release.mockClear();
  });

  it('loads images with the authenticated media API and releases their object URLs on close', async () => {
    const onClose = vi.fn();
    const view = render(
      <ImageViewer
        viewer={{
          images: [{ conversationId: 'conversation-1', fileId: 'file-1', name: 'photo.png' }],
          index: 0,
        }}
        onChangeIndex={vi.fn()}
        onClose={onClose}
      />,
    );

    expect(await screen.findByTestId('lightbox')).toHaveAttribute('data-open', 'true');
    expect(screen.getByAltText('photo.png')).toHaveAttribute('src', 'blob:authenticated-image');
    expect(media.acquire).toHaveBeenCalledWith('conversation-1', 'file-1');

    view.unmount();
    await waitFor(() => {
      expect(media.release).toHaveBeenCalledWith('conversation-1', 'file-1', {
        immediate: true,
      });
    });
  });
});
