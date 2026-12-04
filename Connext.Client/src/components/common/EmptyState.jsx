import { useTranslation } from 'react-i18next';

export default function EmptyState({
  icon = 'bi-chat-dots',
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
}) {
  const { t } = useTranslation();
  return (
    <div className={`cnx-empty-state ${compact ? 'compact' : ''}`}>
      <div className="cnx-empty-illustration" aria-hidden="true">
        <div className="cnx-empty-ring"></div>
        <i className={`bi ${icon}`}></i>
      </div>
      {title && <h3 className="cnx-empty-title">{t(title)}</h3>}
      {description && <p className="cnx-empty-desc">{t(description)}</p>}
      {actionLabel && onAction && (
        <button type="button" className="btn btn-primary cnx-empty-btn" onClick={onAction}>
          {t(actionLabel)}
        </button>
      )}
    </div>
  );
}
