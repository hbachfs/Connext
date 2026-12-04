import { useEffect, useState } from 'react';
import Lightbox from 'yet-another-react-lightbox';
import Counter from 'yet-another-react-lightbox/plugins/counter';
import Download from 'yet-another-react-lightbox/plugins/download';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import 'yet-another-react-lightbox/plugins/counter.css';
import { acquireConversationFileUrl, releaseConversationFileUrl } from '../../api/mediaApi';
import { getErrorMessage } from '../../utils/error';
import { useTranslation } from 'react-i18next';

const LIGHTBOX_PLUGINS = [Counter, Download, Zoom];

export default function ImageViewer({ viewer, onChangeIndex, onClose }) {
  const { t } = useTranslation();
  const [slides, setSlides] = useState([]);
  const [error, setError] = useState('');
  const images = viewer?.images;

  useEffect(() => {
    const previousFocus = document.activeElement;
    return () => previousFocus?.focus?.();
  }, []);

  useEffect(() => {
    if (!images) return undefined;
    let active = true;
    const leases = [];
    setSlides([]);
    setError('');

    const loadSlides = async () => {
      try {
        if (images.length === 0) throw new Error(t('Không thể tải ảnh'));
        const loadedSlides = await Promise.all(
          images.map(async (image) => {
            let src = image.url;
            if (!src?.startsWith('blob:')) {
              if (!image.conversationId || !image.fileId) {
                throw new Error(t('Không thể tải ảnh'));
              }
              src = await acquireConversationFileUrl(image.conversationId, image.fileId);
              if (!active) {
                releaseConversationFileUrl(image.conversationId, image.fileId, {
                  immediate: true,
                });
                return null;
              }
              leases.push({ conversationId: image.conversationId, fileId: image.fileId });
            }

            return {
              src,
              alt: image.name || t('Hình ảnh'),
              download: { url: src, filename: image.name || 'image' },
            };
          }),
        );
        if (active) setSlides(loadedSlides.filter(Boolean));
      } catch (loadError) {
        const shouldReport = active;
        active = false;
        leases.forEach(({ conversationId, fileId }) =>
          releaseConversationFileUrl(conversationId, fileId, { immediate: true }),
        );
        leases.length = 0;
        if (shouldReport) setError(getErrorMessage(loadError, t('Không thể tải ảnh')));
      }
    };

    loadSlides();
    return () => {
      active = false;
      leases.forEach(({ conversationId, fileId }) =>
        releaseConversationFileUrl(conversationId, fileId, { immediate: true }),
      );
    };
  }, [images, t]);

  if (!viewer) return null;

  if (error || slides.length === 0) {
    return (
      <div className="cnx-image-viewer-status" role="dialog" aria-modal="true">
        <div role={error ? 'alert' : 'status'}>{error || t('Đang tải ảnh...')}</div>
        <button
          type="button"
          className="cnx-image-viewer-close"
          autoFocus
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose();
          }}
          onClick={onClose}
        >
          {t('Đóng')}
        </button>
      </div>
    );
  }

  return (
    <Lightbox
      open
      close={onClose}
      slides={slides}
      index={viewer.index}
      plugins={LIGHTBOX_PLUGINS}
      toolbar={{ buttons: ['close', 'zoom', 'download'] }}
      counter={{ separator: ' / ' }}
      controller={{ closeOnBackdropClick: true }}
      labels={{
        Previous: t('Ảnh trước'),
        Next: t('Ảnh tiếp theo'),
        Close: t('Đóng'),
        Slide: t('Hình ảnh'),
        Carousel: t('Bộ sưu tập ảnh'),
        Lightbox: t('Xem ảnh phóng to'),
        'Photo gallery': t('Bộ sưu tập ảnh'),
        '{index} of {total}': t('{index} of {total}'),
        'Zoom in': t('Phóng to ảnh'),
        'Zoom out': t('Thu nhỏ ảnh'),
        Download: t('Tải xuống'),
      }}
      on={{ view: ({ index }) => onChangeIndex(index) }}
    />
  );
}
