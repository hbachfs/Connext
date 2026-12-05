import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MessageItem from '../components/chat/MessageItem.jsx';

vi.mock('../components/media/PdfViewer.jsx', () => ({
  default: ({ file }) => <div data-testid="pdf-preview-document">{file}</div>,
}));

describe('message links', () => {
  it('renders detected links safely with a new-tab security policy', () => {
    render(
      <MessageItem
        message={{
          id: 'message-1',
          type: 'text',
          content:
            'Visit https://example.com, www.example.net, example.org, and person@example.com',
          mine: false,
          time: '2026-11-29T09:05:00',
          reactions: [],
        }}
      />,
    );

    const link = screen.getByRole('link', { name: 'https://example.com' });
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'www.example.net' })).toHaveAttribute(
      'href',
      'https://www.example.net',
    );
    expect(screen.queryByRole('link', { name: 'example.org' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'person@example.com' })).not.toBeInTheDocument();
  });
});

describe('message attachment details', () => {
  it('shows image filename and file size without cropping the preview', () => {
    render(
      <MessageItem
        message={{
          id: 'image-message',
          type: 'image',
          fileName: 'Screenshot.png',
          fileSize: 129 * 1024,
          fileUrl: 'blob:http://localhost/image',
          content: 'Ảnh hôm nay nhé!',
          mine: true,
          time: '2026-11-29T09:05:00',
          reactions: [],
        }}
      />,
    );

    expect(screen.getByText('Ảnh hôm nay nhé!')).toBeInTheDocument();
    expect(screen.getByText('129.0 KB · PNG')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Screenshot.png' })).toHaveClass('msg-image');
    expect(screen.getByRole('img', { name: 'Screenshot.png' }).closest('.msg-line')).toHaveClass(
      'has-image-message',
    );
  });

  it('opens a PDF preview and keeps a separate download action', async () => {
    render(
      <MessageItem
        message={{
          id: 'pdf-message',
          type: 'file',
          fileName: 'BaoCao.pdf',
          fileSize: 3.8 * 1024 * 1024,
          fileUrl: 'blob:http://localhost/report',
          mine: true,
          time: '2026-11-29T09:05:00',
          reactions: [],
        }}
      />,
    );

    expect(screen.getByText('BaoCao.pdf')).toBeInTheDocument();
    expect(screen.getByText('3.8 MB · PDF')).toBeInTheDocument();
    const downloadButton = screen.getByRole('button', { name: 'Download' });
    expect(downloadButton).toHaveClass('msg-download-button');
    expect(downloadButton.closest('.msg-file-actions')).toContainElement(
      screen.getByRole('button', { name: 'Preview BaoCao.pdf' }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Preview BaoCao.pdf' }));
    expect(await screen.findByRole('dialog', { name: 'Preview BaoCao.pdf' })).toBeInTheDocument();
    expect(await screen.findByTestId('pdf-preview-document')).toHaveTextContent(
      'blob:http://localhost/report',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('renders playable video attachments with their file metadata', async () => {
    render(
      <MessageItem
        message={{
          id: 'video-message',
          type: 'file',
          fileName: 'Demo.mp4',
          fileSize: 15.6 * 1024 * 1024,
          fileUrl: 'blob:http://localhost/video',
          mine: true,
          time: '2026-11-29T09:05:00',
          reactions: [],
        }}
      />,
    );

    const messageLine = screen
      .getByRole('button', { name: 'Play video Demo.mp4' })
      .closest('.msg-line');
    expect(messageLine).toHaveClass('has-video-message');
    expect(messageLine.querySelector('.msg-video-type-icon')).not.toBeInTheDocument();

    expect(screen.getByText('15.6 MB · MP4')).toBeInTheDocument();
    const downloadButton = screen.getByRole('button', { name: 'Download' });
    expect(downloadButton).toHaveClass('msg-download-button');
    expect(downloadButton.closest('.msg-video-details')).toContainElement(
      screen.getByText('Demo.mp4'),
    );
    expect(messageLine.querySelector('.msg-meta-row')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Play video Demo.mp4' }));
    await waitFor(() => expect(screen.getByLabelText('Demo.mp4')).toHaveClass('msg-video-player'));
  });
});
