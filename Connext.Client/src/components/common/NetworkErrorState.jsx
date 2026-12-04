import { useTranslation } from 'react-i18next';

export default function NetworkErrorState({
  title = 'Không thể tải dữ liệu',
  message,
  onRetry,
  retrying = false,
  compact = false,
}) {
  const { t } = useTranslation();
  const messageText = message ?? t('Mất kết nối hoặc máy chủ chưa phản hồi. Vui lòng thử lại.');
  return (
    <div className={`cnx-network-error ${compact ? 'compact' : ''}`} role="alert">
      <div className="cnx-network-icon" aria-hidden="true">
        <i className="bi bi-wifi-off"></i>
      </div>
      <div className="cnx-network-title">{t(title)}</div>
      <p className="cnx-network-desc">{messageText}</p>
      {onRetry && (
        <button
          type="button"
          className="btn btn-primary cnx-retry-btn"
          disabled={retrying}
          onClick={onRetry}
        >
          {retrying ? (
            <>
              <span
                className="spinner-border spinner-border-sm me-2"
                role="status"
                aria-hidden="true"
              ></span>
              {t('Đang thử lại...')}
            </>
          ) : (
            <>
              <i className="bi bi-arrow-clockwise me-1" aria-hidden="true"></i>
              {t('Thử lại')}
            </>
          )}
        </button>
      )}
    </div>
  );
}
