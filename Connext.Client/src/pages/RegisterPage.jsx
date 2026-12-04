import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthBackground from '../components/common/AuthBackground.jsx';
import LoadingButton from '../components/common/LoadingButton.jsx';
import * as authApi from '../api/authApi';
import { toast } from '../store/uiStore';
import { getErrorMessage } from '../utils/error';
import {
  normalizePhone,
  validateEmail,
  validatePhone,
  validateRequired,
} from '../utils/validation';
import { useTranslation } from 'react-i18next';

export default function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const refs = {
    fullName: useRef(null),
    phone: useRef(null),
    email: useRef(null),
  };

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));
  };

  const validate = () => {
    const next = {
      fullName: validateRequired(form.fullName, t('họ và tên')),
      phone: validatePhone(form.phone),
      email: validateEmail(form.email, { required: true }),
    };
    setErrors(next);
    const firstInvalid = Object.keys(next).find((k) => next[k]);
    if (firstInvalid) {
      refs[firstInvalid]?.current?.focus();
      return false;
    }
    return true;
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (submitting || !validate()) return;

    setSubmitting(true);
    try {
      // BE tự tạo mật khẩu tạm và gửi qua email, nên không gửi mật khẩu lên
      const data = await authApi.register({
        fullName: form.fullName.trim(),
        phone: normalizePhone(form.phone),
        email: form.email.trim(),
      });
      toast.success(
        data?.message || t('Đăng ký thành công! Mật khẩu tạm đã được gửi tới email của bạn.'),
      );
      navigate('/login');
    } catch (err) {
      toast.error(getErrorMessage(err, t('Đăng ký thất bại, vui lòng thử lại')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthBackground>
      <div className="auth-card compact">
        <div className="auth-logo" aria-hidden="true">
          <i className="fa-regular fa-comment-dots"></i>
        </div>
        <h4 className="text-center mb-4">{t('Chào mừng các bạn!')}</h4>

        <form onSubmit={handleRegister} noValidate>
          <div className="mb-2">
            <label htmlFor="fullName" className="form-label">
              {t('Họ và tên')}
            </label>
            <div className={`input-group ${errors.fullName ? 'is-invalid' : ''}`}>
              <span className="input-group-text" aria-hidden="true">
                <i className="fa-solid fa-user"></i>
              </span>
              <input
                ref={refs.fullName}
                type="text"
                id="fullName"
                className="form-control"
                placeholder={t('Nhập họ và tên của bạn')}
                autoComplete="name"
                autoFocus
                value={form.fullName}
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'reg-name-err' : undefined}
                onChange={set('fullName')}
              />
            </div>
            {errors.fullName && (
              <div id="reg-name-err" className="field-error" role="alert">
                {errors.fullName}
              </div>
            )}
          </div>

          <div className="mb-2">
            <label htmlFor="phone" className="form-label">
              {t('Số điện thoại')}
            </label>
            <div className={`input-group ${errors.phone ? 'is-invalid' : ''}`}>
              <span className="input-group-text" aria-hidden="true">
                <i className="fa-solid fa-phone"></i>
              </span>
              <input
                ref={refs.phone}
                type="tel"
                id="phone"
                className="form-control"
                placeholder={t('Nhập số điện thoại')}
                autoComplete="tel"
                value={form.phone}
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? 'reg-phone-err' : undefined}
                onChange={set('phone')}
              />
            </div>
            {errors.phone && (
              <div id="reg-phone-err" className="field-error" role="alert">
                {errors.phone}
              </div>
            )}
          </div>

          <div className="mb-3">
            <label htmlFor="email" className="form-label">
              {t('Địa chỉ email')}
            </label>
            <div className={`input-group ${errors.email ? 'is-invalid' : ''}`}>
              <span className="input-group-text" aria-hidden="true">
                <i className="fa-solid fa-envelope"></i>
              </span>
              <input
                ref={refs.email}
                type="email"
                id="email"
                className="form-control"
                placeholder={t('Nhập email của bạn')}
                autoComplete="email"
                value={form.email}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'reg-email-err' : 'reg-email-hint'}
                onChange={set('email')}
              />
            </div>
            {errors.email ? (
              <div id="reg-email-err" className="field-error" role="alert">
                {errors.email}
              </div>
            ) : (
              <div id="reg-email-hint" className="form-text">
                {t('Mật khẩu tạm sẽ được gửi tới email này.')}
              </div>
            )}
          </div>

          <LoadingButton
            type="submit"
            className="btn btn-primary w-100 py-3"
            loading={submitting}
            loadingText={t('Đang tạo tài khoản...')}
          >
            {t('Đăng ký')}
          </LoadingButton>
        </form>

        <p className="text-center text-muted-cnx mt-4 mb-0">
          {t('Đã có tài khoản?')} <Link to="/login">{t('Đăng nhập')}</Link>
        </p>
      </div>
    </AuthBackground>
  );
}
