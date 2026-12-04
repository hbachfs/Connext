import { useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import AuthBackground from '../components/common/AuthBackground.jsx';
import PasswordInput from '../components/common/PasswordInput.jsx';
import LoadingButton from '../components/common/LoadingButton.jsx';
import * as userApi from '../api/userApi';
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/uiStore';
import { getErrorMessage } from '../utils/error';
import {
  validateConfirmPassword,
  validatePassword,
  validateStrongPassword,
} from '../utils/validation';
import { useTranslation } from 'react-i18next';

// Màn bắt buộc đổi mật khẩu lần đầu: tài khoản mới đăng ký đang dùng mật khẩu tạm BE gửi qua email
export default function ChangePasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);
  const logout = useAuthStore((s) => s.logout);

  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const refs = {
    currentPassword: useRef(null),
    newPassword: useRef(null),
    confirmPassword: useRef(null),
  };

  if (!token) return <Navigate to="/login" replace />;

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));
  };

  const validate = () => {
    const next = {
      currentPassword: validatePassword(form.currentPassword, { minLength: 1 }),
      newPassword: validateStrongPassword(form.newPassword),
      confirmPassword: validateConfirmPassword(form.newPassword, form.confirmPassword),
    };
    if (!next.newPassword && form.newPassword === form.currentPassword) {
      next.newPassword = t('Mật khẩu mới phải khác mật khẩu tạm');
    }
    setErrors(next);
    const firstInvalid = Object.keys(next).find((k) => next[k]);
    if (firstInvalid) {
      refs[firstInvalid]?.current?.focus();
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !validate()) return;

    setSubmitting(true);
    try {
      await userApi.changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      updateUser({ mustChangePassword: false });
      toast.success(t('Đổi mật khẩu thành công'));
      navigate('/chat', { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, t('Đổi mật khẩu thất bại')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUseOtherAccount = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <AuthBackground>
      <div className="auth-card compact">
        <div className="auth-logo" aria-hidden="true">
          <i className="fa-solid fa-key"></i>
        </div>
        <h4 className="text-center mb-1">{t('Đổi mật khẩu lần đầu')}</h4>
        <p className="text-center text-muted-cnx mb-4">
          {t('Bạn đang dùng mật khẩu tạm. Hãy đặt mật khẩu mới để tiếp tục.')}
        </p>

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-2">
            <label htmlFor="currentPassword" className="form-label">
              {t('Mật khẩu tạm (trong email)')}
            </label>
            <PasswordInput
              ref={refs.currentPassword}
              id="currentPassword"
              icon="fa-lock"
              placeholder={t('Nhập mật khẩu tạm')}
              autoComplete="current-password"
              autoFocus
              value={form.currentPassword}
              hasError={Boolean(errors.currentPassword)}
              aria-describedby={errors.currentPassword ? 'cp-current-err' : undefined}
              onChange={set('currentPassword')}
            />
            {errors.currentPassword && (
              <div id="cp-current-err" className="field-error" role="alert">
                {errors.currentPassword}
              </div>
            )}
          </div>

          <div className="mb-2">
            <label htmlFor="newPassword" className="form-label">
              {t('Mật khẩu mới')}
            </label>
            <PasswordInput
              ref={refs.newPassword}
              id="newPassword"
              icon="fa-lock"
              placeholder={t('Nhập mật khẩu mới')}
              autoComplete="new-password"
              value={form.newPassword}
              hasError={Boolean(errors.newPassword)}
              aria-describedby={errors.newPassword ? 'cp-new-err' : 'cp-new-hint'}
              onChange={set('newPassword')}
            />
            {errors.newPassword ? (
              <div id="cp-new-err" className="field-error" role="alert">
                {errors.newPassword}
              </div>
            ) : (
              <div id="cp-new-hint" className="form-text">
                {t('Ít nhất 8 ký tự, có chữ hoa, chữ thường, chữ số và ký tự đặc biệt.')}
              </div>
            )}
          </div>

          <div className="mb-3">
            <label htmlFor="confirmPassword" className="form-label">
              {t('Nhập lại mật khẩu')}
            </label>
            <PasswordInput
              ref={refs.confirmPassword}
              id="confirmPassword"
              icon="fa-lock"
              placeholder={t('Nhập lại mật khẩu')}
              autoComplete="new-password"
              value={form.confirmPassword}
              hasError={Boolean(errors.confirmPassword)}
              aria-describedby={errors.confirmPassword ? 'cp-confirm-err' : undefined}
              onChange={set('confirmPassword')}
            />
            {errors.confirmPassword && (
              <div id="cp-confirm-err" className="field-error" role="alert">
                {errors.confirmPassword}
              </div>
            )}
          </div>

          <LoadingButton
            type="submit"
            className="btn btn-primary w-100 py-3"
            loading={submitting}
            loadingText={t('Đang lưu...')}
          >
            {t('Đổi mật khẩu')}
          </LoadingButton>
        </form>

        <p className="text-center mt-3 mb-0">
          <button type="button" className="btn btn-link p-0" onClick={handleUseOtherAccount}>
            {t('Đăng nhập bằng tài khoản khác')}
          </button>
        </p>
      </div>
    </AuthBackground>
  );
}
