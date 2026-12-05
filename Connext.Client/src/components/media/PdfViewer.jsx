import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export default function PdfViewer({ file, initialPage = 1, width = 720 }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(1);
  const [error, setError] = useState('');
  const pageContainerRef = useRef(null);
  const [renderWidth, setRenderWidth] = useState(width);

  useEffect(() => {
    setPage(Math.max(1, initialPage));
    setPageCount(0);
    setError('');
  }, [file, initialPage]);

  useEffect(() => {
    const container = pageContainerRef.current;
    if (!container) return undefined;

    const updateWidth = () => {
      setRenderWidth(Math.min(width, Math.max(1, container.clientWidth - 32)));
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    return () => observer.disconnect();
  }, [width]);

  const handleLoadError = (loadError) => {
    setError(loadError.message || t('Không thể tải tệp PDF.'));
  };

  return (
    <section className="media-pdf" aria-label={t('Trình đọc PDF')}>
      <div className="media-pdf-toolbar">
        <button
          type="button"
          className="media-icon-button"
          aria-label={t('Trang trước')}
          disabled={page <= 1 || pageCount === 0}
          onClick={() => setPage((current) => Math.max(1, current - 1))}
        >
          <ChevronLeft size={18} />
        </button>
        <span className="media-page-count" aria-live="polite">
          {t('Trang {{page}} / {{count}}', { page, count: pageCount || '…' })}
        </span>
        <button
          type="button"
          className="media-icon-button"
          aria-label={t('Trang sau')}
          disabled={pageCount === 0 || page >= pageCount}
          onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
        >
          <ChevronRight size={18} />
        </button>
        <span className="media-toolbar-spacer" />
        <button
          type="button"
          className="media-icon-button"
          aria-label={t('Thu nhỏ')}
          disabled={scale <= 0.6}
          onClick={() => setScale((current) => Math.max(0.6, current - 0.2))}
        >
          <ZoomOut size={18} />
        </button>
        <button
          type="button"
          className="media-icon-button"
          aria-label={t('Phóng to')}
          disabled={scale >= 2}
          onClick={() => setScale((current) => Math.min(2, current + 0.2))}
        >
          <ZoomIn size={18} />
        </button>
      </div>

      <div className="media-pdf-page" ref={pageContainerRef}>
        {error ? (
          <div className="media-error" role="alert">
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        ) : (
          <Document
            file={file}
            loading={
              <div className="media-loading" role="status">
                <Loader2 className="media-spin" size={22} />
                <span>{t('Đang tải PDF...')}</span>
              </div>
            }
            onLoadSuccess={({ numPages }) => {
              setPageCount(numPages);
              setPage((current) => Math.min(Math.max(1, current), numPages));
            }}
            onLoadError={handleLoadError}
          >
            <Page
              pageNumber={page}
              width={renderWidth * scale}
              renderAnnotationLayer
              renderTextLayer
              loading={
                <div className="media-loading" role="status">
                  <Loader2 className="media-spin" size={22} />
                  <span>{t('Đang hiển thị trang...')}</span>
                </div>
              }
            />
          </Document>
        )}
      </div>
    </section>
  );
}
