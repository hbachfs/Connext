import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// Ô mật khẩu có nút ẩn/hiện. Hỗ trợ ref (React 19) và props validation (aria-invalid, aria-describedby...)
export default function PasswordInput({
  ref,
  id,
  icon,
  placeholder,
  value,
  onChange,
  hasError = false,
  className = '',
  ...rest
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <div className={`input-group ${hasError ? 'is-invalid' : ''} ${className}`.trim()}>
      {icon && (
        <span className="input-group-text" aria-hidden="true">
          <i className={`fa-solid ${icon}`}></i>
        </span>
      )}
      <input
        ref={ref}
        type={visible ? 'text' : 'password'}
        id={id}
        className={`form-control ${hasError ? 'is-invalid' : ''}`.trim()}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        aria-invalid={hasError || undefined}
        {...rest}
      />
      <button
        type="button"
        className="btn toggle-pass"
        aria-label={t(visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu')}
        onClick={() => setVisible((v) => !v)}
      >
        <i className={visible ? 'bi bi-eye-slash' : 'bi bi-eye'} aria-hidden="true"></i>
      </button>
    </div>
  );
}
