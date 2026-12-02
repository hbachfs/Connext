import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthBackground from '../components/common/AuthBackground.jsx';
import PasswordInput from '../components/common/PasswordInput.jsx';
import LoadingButton from '../components/common/LoadingButton.jsx';
import * as authApi from '../api/authApi';
import { toast } from '../store/uiStore';
import { getErrorMessage } from '../utils/error';
import {
  getPasswordStrength,
  validateConfirmPassword,
  validateEmail,
  validateStrongPassword,
} from '../utils/validation';
import { useTranslation } from 'react-i18next';

const OTP_LENGTH = 6;

function BackToLogin() {
  const { t } = useTranslation();
  return (
    <Link to="/login" className="small text-muted-cnx text-decoration-none">
      <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i> {t('Quay lại đăng nhập')}
    </Link>
  );
}

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(''));
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const otpRefs = useRef([]);
  const emailRef = useRef(null);
  const newPassRef = useRef(null);
  const confirmPassRef = useRef(null);

  const code = otp.join('');
  const strength = getPasswordStrength(newPassword);

  const handleSendCode = async (e) => {
    e?.preventDefault?.();
    const emailErr = validateEmail(email, { required: true });
    if (emailErr) {
      setErrors({ email: emailErr });
      emailRef.current?.focus();
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      await authApi.sendResetCode(email.trim());
      setErrors({});
      setStep(2);
      toast.success(t('Đã gửi mã khôi phục về email của bạn'));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể gửi mã khôi phục')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setErrors({ otp: t('Vui lòng nhập đủ 6 chữ số OTP') });
      const firstEmpty = otp.findIndex((d) => !d);
      otpRefs.current[firstEmpty === -1 ? 0 : firstEmpty]?.focus();
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await authApi.verifyResetCode({ email: email.trim(), code });
      if (!res?.token) throw new Error(t('Máy chủ không trả về mã đặt lại hợp lệ'));
      setResetToken(res.token);
      setErrors({});
      setStep(3);
      toast.success(t('Xác thực OTP thành công'));
    } catch (err) {
      toast.error(getErrorMessage(err, t('Mã OTP không chính xác hoặc đã hết hạn')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    const next = {
      newPassword: validateStrongPassword(newPassword),
      confirmPassword: validateConfirmPassword(newPassword, confirmPassword),
    };
    setErrors(next);
    if (next.newPassword) {
      newPassRef.current?.focus();
      return;
    }
    if (next.confirmPassword) {
      confirmPassRef.current?.focus();
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      await authApi.resetPassword({ token: resetToken, newPassword });
      toast.success(t('Đổi mật khẩu thành công! Vui lòng đăng nhập lại.'));
      navigate('/login');
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể đặt lại mật khẩu')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (i, e) => {
    const digit = e.target.value.replace(/[^0-9]/g, '').slice(-1);
    setOtp((cur) => cur.map((v, idx) => (idx === i ? digit : v)));
    if (errors.otp) setErrors((prev) => ({ ...prev, otp: '' }));
    if (digit && i < OTP_LENGTH - 1) otpRefs.current[i + 1]?.focus();
  };

  const handleOtpKeyDown = (i, e) => {
    if (e.key === 'Backspace' && !otp[i] && i > 0) {
      setOtp((cur) => cur.map((v, idx) => (idx === i - 1 ? '' : v)));
      otpRefs.current[i - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    const text = e.clipboardData?.getData('text')?.replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!text) return;
    e.preventDefault();
    const filled = Array.from({ length: OTP_LENGTH }, (_, idx) => text[idx] || '');
    setOtp(filled);
    setErrors((prev) => ({ ...prev, otp: '' }));
    otpRefs.current[Math.min(text.length, OTP_LENGTH - 1)]?.focus();
  };

  return (
    <AuthBackground>
      <div className="auth-card sm">
        {step === 1 && (
          <form id="step1" onSubmit={handleSendCode} noValidate>
            <BackToLogin />
            <h4 className="fw-bold mt-3 mb-3">{t('Đặt lại mật khẩu')}</h4>
            <p className="text-muted-cnx small mb-4">
              {t(
                'Nhập địa chỉ email của bạn và chúng tôi sẽ gửi mã khôi phục để bạn đặt lại mật khẩu.',
              )}
            </p>
            <div className="mb-4">
              <label htmlFor="email" className="form-label">
                {t('Địa chỉ email')}
              </label>
              <div className={`input-group ${errors.email ? 'is-invalid' : ''}`}>
                <span className="input-group-text" aria-hidden="true">
                  <i className="fa-solid fa-envelope"></i>
                </span>
                <input
                  ref={emailRef}
                  type="email"
                  id="email"
                  className="form-control"
                  placeholder={t('Nhập email của bạn')}
                  autoComplete="email"
                  autoFocus
                  value={email}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'reset-email-err' : undefined}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                  }}
                />
              </div>
              {errors.email && (
                <div id="reset-email-err" className="field-error" role="alert">
                  {errors.email}
                </div>
              )}
            </div>
            <LoadingButton
              type="submit"
              className="btn btn-primary w-100 py-2"
              loading={submitting}
              loadingText={t('Đang gửi mã...')}
            >
              {t('Gửi mã khôi phục')}
            </LoadingButton>
          </form>
        )}

        {step === 2 && (
          <form id="step2" onSubmit={handleVerify} noValidate>
            <BackToLogin />
            <h4 className="fw-bold mt-3 mb-3">{t('Nhập mã')}</h4>
            <p className="text-muted-cnx small mb-1">
              {t('Hãy nhập mã 6 chữ số chúng tôi đã gửi tới')} <strong>{email}</strong>
            </p>

            <div
              className="otp"
              role="group"
              aria-label={t('Mã xác thực OTP')}
              onPaste={handleOtpPaste}
            >
              {otp.map((value, i) => (
                <input
                  key={i}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  aria-label={t('Chữ số OTP thứ {{number}}', { number: i + 1 })}
                  value={value}
                  ref={(el) => (otpRefs.current[i] = el)}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => handleOtpChange(i, e)}
                  onKeyDown={(e) => handleOtpKeyDown(i, e)}
                />
              ))}
            </div>
            {errors.otp && (
              <div className="field-error mb-3" role="alert">
                {errors.otp}
              </div>
            )}

            <LoadingButton
              type="submit"
              className="btn btn-primary w-100 py-2 mb-2"
              loading={submitting}
              loadingText={t('Đang xác thực...')}
            >
              {t('Xác thực')}
            </LoadingButton>
            <button
              type="button"
              className="btn btn-gray w-100 py-2 mb-3"
              disabled={submitting}
              onClick={handleSendCode}
            >
              {t('Gửi lại mã')}
            </button>
            <p className="text-center small mb-0">
              <button
                type="button"
                className="btn btn-link p-0 small text-decoration-none"
                onClick={() => {
                  setStep(1);
                  setErrors({});
                }}
              >
                {t('Thử với email khác')}
              </button>
            </p>
          </form>
        )}

        {step === 3 && (
          <form id="step3" onSubmit={handleResetPassword} noValidate>
            <BackToLogin />
            <h4 className="text-center fw-bold mt-3 mb-3">{t('Đặt lại mật khẩu')}</h4>
            <div className="mb-3">
              <label htmlFor="newPassword" className="form-label">
                {t('Mật khẩu mới')}
              </label>
              <PasswordInput
                ref={newPassRef}
                id="newPassword"
                icon="fa-lock"
                placeholder={t('Ít nhất 8 ký tự')}
                autoComplete="new-password"
                value={newPassword}
                hasError={Boolean(errors.newPassword)}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (errors.newPassword) setErrors((p) => ({ ...p, newPassword: '' }));
                }}
              />
              {newPassword && (
                <div className={`password-strength ${strength.level}`} aria-live="polite">
                  <span className="strength-bars">
                    <i className={strength.score >= 1 ? 'on' : ''}></i>
                    <i className={strength.score >= 2 ? 'on' : ''}></i>
                    <i className={strength.score >= 3 ? 'on' : ''}></i>
                  </span>
                  <span>
                    {t('Độ mạnh:')} {strength.label}
                  </span>
                </div>
              )}
              {errors.newPassword && (
                <div className="field-error" role="alert">
                  {errors.newPassword}
                </div>
              )}
            </div>
            <div className="mb-4">
              <label htmlFor="confirmPassword" className="form-label">
                {t('Nhập lại mật khẩu')}
              </label>
              <PasswordInput
                ref={confirmPassRef}
                id="confirmPassword"
                icon="fa-lock"
                placeholder={t('Nhập lại mật khẩu')}
                autoComplete="new-password"
                value={confirmPassword}
                hasError={Boolean(errors.confirmPassword)}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword) setErrors((p) => ({ ...p, confirmPassword: '' }));
                }}
              />
              {errors.confirmPassword && (
                <div className="field-error" role="alert">
                  {errors.confirmPassword}
                </div>
              )}
            </div>
            <LoadingButton
              type="submit"
              className="btn btn-primary w-100 py-2"
              loading={submitting}
              loadingText={t('Đang đổi mật khẩu...')}
            >
              {t('Đổi mật khẩu')}
            </LoadingButton>
          </form>
        )}
      </div>
    </AuthBackground>
  );
}
