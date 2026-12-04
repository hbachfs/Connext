import { useTranslation } from 'react-i18next';

export default function LoadingButton({
  loading = false,
  loadingText,
  disabled = false,
  children,
  className = 'btn btn-primary',
  type = 'button',
  ...rest
}) {
  const { t } = useTranslation();
  return (
    <button
      type={type}
      className={className}
      disabled={disabled || loading}
      aria-busy={loading}
      {...rest}
    >
      {loading ? (
        <span className="cnx-btn-loading">
          <span
            className="spinner-border spinner-border-sm"
            role="status"
            aria-hidden="true"
          ></span>
          <span>
            {loadingText ? t(loadingText) : typeof children === 'string' ? t(children) : children}
          </span>
        </span>
      ) : typeof children === 'string' ? (
        t(children)
      ) : (
        children
      )}
    </button>
  );
}
