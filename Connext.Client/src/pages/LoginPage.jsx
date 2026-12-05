import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthBackground from '../components/common/AuthBackground.jsx';
import PasswordInput from '../components/common/PasswordInput.jsx';
import FormField from '../components/form/FormField.jsx';
import LoadingButton from '../components/common/LoadingButton.jsx';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '../schemas/index.js';
import * as authApi from '../api/authApi';
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/uiStore';
import { getErrorMessage } from '../utils/error';
import { normalizePhone } from '../utils/validation';
import { useTranslation } from 'react-i18next';

export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [rememberMe, setRememberMe] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema(t)),
    defaultValues: { phone: '', password: '' },
  });

  const handleLogin = async ({ phone, password }) => {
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

        <form onSubmit={handleSubmit(handleLogin)} noValidate>
          <FormField
            id="phone"
            label={t('Số điện thoại')}
            error={errors.phone?.message}
            className="mb-3"
          >
            <>
              <div className={`input-group ${errors.phone ? 'is-invalid' : ''}`}>
                <span className="input-group-text" aria-hidden="true">
                  <i className="fa-solid fa-phone"></i>
                </span>
                <input
                  type="tel"
                  id="phone"
                  className={`form-control ${errors.phone ? 'is-invalid' : ''}`}
                  placeholder={t('Nhập số điện thoại')}
                  autoComplete="tel"
                  autoFocus
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'phone-error' : undefined}
                  {...register('phone')}
                />
              </div>
            </>
          </FormField>

          <FormField
            id="password"
            label={t('Mật khẩu')}
            error={errors.password?.message}
            className="mb-3"
          >
            <PasswordInput
              id="password"
              icon="fa-lock"
              placeholder={t('Nhập mật khẩu')}
              autoComplete="current-password"
              hasError={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined}
              {...register('password')}
            />
          </FormField>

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
            loading={isSubmitting}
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
