import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthBackground from '../components/common/AuthBackground.jsx';
import PasswordInput from '../components/common/PasswordInput.jsx';
import LoadingButton from '../components/common/LoadingButton.jsx';
import * as authApi from '../api/authApi';
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/uiStore';
import { getErrorMessage } from '../utils/error';
import { normalizePhone, validatePassword, validatePhone } from '../utils/validation';
import { useTranslation } from 'react-i18next';

export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const phoneRef = useRef(null);
  const passwordRef = useRef(null);

  const clearError = (field) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: '' } : prev));

  const validate = () => {
    const next = {
      phone: validatePhone(phone),
      password: validatePassword(password, { minLength: 1 }),
    };
    setErrors(next);
    if (next.phone) {
      phoneRef.current?.focus();
      return false;
    }
    if (next.password) {
      passwordRef.current?.focus();
      return false;
    }
    return true;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (submitting || !validate()) return;

    setSubmitting(true);
    try {
      const data = await authApi.login({ phone: normalizePhone(phone), password });
      if (!data?.token) {
        toast.error(t('Máy chủ không trả về phiên đăng nhập hợp lệ'));
        return;
      }
      setAuth(data.token, data.user, rememberMe);
      toast.success(t('Đăng nhập thành công'));
      // Lần đầu đăng nhập bằng mật khẩu tạm thì phải đổi mật khẩu trước
      navigate(data.user?.mustChangePassword ? '/change-password' : '/chat');
    } catch (err) {
      toast.error(getErrorMessage(err, t('Số điện thoại hoặc mật khẩu không đúng')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthBackground>
      <div className="auth-card">
        <div className="auth-logo" aria-hidden="true">
          <i className="fa-regular fa-comment-dots"></i>
        </div>
        <h4 className="text-center mb-1">{t('Chào mừng trở lại!')}</h4>
        <p className="text-center text-muted-cnx fs-6 mb-4">
          {t('Đăng nhập để tiếp tục trò chuyện')}
        </p>

        <form onSubmit={handleLogin} noValidate>
          <div className="mb-3">
            <label htmlFor="phone" className="form-label">
              {t('Số điện thoại')}
            </label>
            <div className={`input-group ${errors.phone ? 'is-invalid' : ''}`}>
              <span className="input-group-text" aria-hidden="true">
                <i className="fa-solid fa-phone"></i>
              </span>
              <input
                ref={phoneRef}
                type="tel"
                id="phone"
                className="form-control"
                placeholder={t('Nhập số điện thoại')}
                autoComplete="tel"
                autoFocus
                value={phone}
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? 'login-phone-err' : undefined}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearError('phone');
                }}
              />
            </div>
            {errors.phone && (
              <div id="login-phone-err" className="field-error" role="alert">
                {errors.phone}
              </div>
            )}
          </div>

          <div className="mb-3">
            <label htmlFor="password" className="form-label">
              {t('Mật khẩu')}
            </label>
            <PasswordInput
              ref={passwordRef}
              id="password"
              icon="fa-lock"
              placeholder={t('Nhập mật khẩu')}
              autoComplete="current-password"
              value={password}
              hasError={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-pass-err' : undefined}
              onChange={(e) => {
                setPassword(e.target.value);
                clearError('password');
              }}
            />
            {errors.password && (
              <div id="login-pass-err" className="field-error" role="alert">
                {errors.password}
              </div>
            )}
          </div>

          <div className="form-check mb-3">
            <input
              id="rememberMe"
              type="checkbox"
              className="form-check-input"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
            />
            <label className="form-check-label" htmlFor="rememberMe">
              {t('Ghi nhớ tôi trên thiết bị này')}
            </label>
            <div className="form-text">{t('Chỉ bật trên thiết bị cá nhân của bạn.')}</div>
          </div>

          <div className="text-end mb-3">
            <Link to="/reset-password">{t('Quên mật khẩu?')}</Link>
          </div>

          <LoadingButton
            type="submit"
            className="btn btn-primary w-100 py-2"
            loading={submitting}
            loadingText={t('Đang đăng nhập...')}
          >
            {t('Đăng nhập')}
          </LoadingButton>
        </form>

        <p className="text-center small text-muted-cnx mt-3 mb-0">
          {t('Chưa có tài khoản?')} <Link to="/register">{t('Đăng ký ngay')}</Link>
        </p>
      </div>
    </AuthBackground>
  );
}
