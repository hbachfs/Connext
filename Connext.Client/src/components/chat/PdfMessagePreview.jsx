import { lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import ModalDialog from '../common/ModalDialog.jsx';
import useAuthedBlobUrl from '../common/useAuthedBlobUrl.js';
import { formatFileSize } from '../../utils/format.js';
import './PdfMessagePreview.css';
import '../media/media.css';

const PdfViewer = lazy(() => import('../media/PdfViewer.jsx'));

export default function PdfMessagePreview({ message, onClose }) {
  const { t } = useTranslation();
  const { url, error, loading } = useAuthedBlobUrl(
    message.conversationId,
    message.mediaId ?? message.fileId,
    message.fileUrl,
  );
  const title = message.fileName || t('Tài liệu PDF');

  return createPortal(
    <ModalDialog
      open
      onClose={onClose}
      ariaLabel={t('Xem trước {{name}}', { name: title })}
      className="cnx-pdf-preview-dialog"
      overlayId="cnx-pdf-preview-overlay"
    >
      <header className="cnx-pdf-preview-header">
        <div className="cnx-pdf-preview-title">
          <strong>{title}</strong>
          {message.fileSize != null && Number.isFinite(Number(message.fileSize)) && (
            <span>{t('Dung lượng {{size}}', { size: formatFileSize(Number(message.fileSize)) })}</span>
          )}
        </div>
        <button
          type="button"
          className="cnx-pdf-preview-close"
          aria-label={t('Đóng')}
          onClick={onClose}
        >
          <i className="bi bi-x-lg" aria-hidden="true"></i>
        </button>
      </header>
      <div className="cnx-pdf-preview-content">
        {loading ? (
          <div className="cnx-pdf-preview-state" role="status">
            {t('Đang tải PDF...')}
          </div>
        ) : error || !url ? (
          <div className="cnx-pdf-preview-state is-error" role="alert">
            {error || t('Không thể tải tệp PDF.')}
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="cnx-pdf-preview-state" role="status">
                {t('Đang mở trình đọc PDF...')}
              </div>
            }
          >
            <PdfViewer file={url} width={860} />
          </Suspense>
        )}
      </div>
    </ModalDialog>,
    document.body,
  );
}
