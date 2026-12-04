// Các hàm kiểm tra dữ liệu đầu vào dùng chung cho toàn bộ form
export const PHONE_REGEX = /^(0|\+?84)\d{8,10}$|^\+?\d{9,15}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizePhone(value = '') {
  return String(value)
    .replace(/[\s.-]/g, '')
    .trim();
}

export function validatePhone(value) {
  const cleaned = normalizePhone(value);
  if (!cleaned) return i18n.t('Vui lòng nhập số điện thoại');
  if (!PHONE_REGEX.test(cleaned)) return i18n.t('Số điện thoại không hợp lệ (9-15 chữ số)');
  return '';
}

export function validateEmail(value, { required = false } = {}) {
  const v = String(value ?? '').trim();
  if (!v) return required ? i18n.t('Vui lòng nhập địa chỉ email') : '';
  if (!EMAIL_REGEX.test(v)) return i18n.t('Địa chỉ email không đúng định dạng');
  return '';
}

export function validateRequired(value, label) {
  if (!String(value ?? '').trim()) return i18n.t('Vui lòng nhập {{label}}', { label });
  return '';
}

export function validatePassword(value, { minLength = 6 } = {}) {
  if (!value) return i18n.t('Vui lòng nhập mật khẩu');
  if (value.length < minLength)
    return i18n.t('Mật khẩu phải có ít nhất {{count}} ký tự', { count: minLength });
  return '';
}

// Khớp PasswordPolicy của BE: ít nhất 8 ký tự, có chữ hoa, chữ thường, chữ số và ký tự đặc biệt
export function validateStrongPassword(value) {
  if (!value) return i18n.t('Vui lòng nhập mật khẩu');
  if (
    value.length < 8 ||
    !/\p{Lu}/u.test(value) ||
    !/\p{Ll}/u.test(value) ||
    !/\p{Nd}/u.test(value) ||
    !/[^\p{L}\p{Nd}\s]/u.test(value)
  ) {
    return i18n.t(
      'Mật khẩu phải có ít nhất 8 ký tự, bao gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.',
    );
  }
  return '';
}

export function validateConfirmPassword(password, confirmPassword) {
  if (!confirmPassword) return i18n.t('Vui lòng nhập lại mật khẩu');
  if (password !== confirmPassword) return i18n.t('Mật khẩu nhập lại không khớp');
  return '';
}

// Đánh giá độ mạnh mật khẩu để hiển thị thanh gợi ý cho người dùng
export function getPasswordStrength(password = '') {
  if (!password) return { score: 0, label: '', level: '' };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 2) return { score: 1, label: i18n.t('Yếu'), level: 'weak' };
  if (score <= 3) return { score: 2, label: i18n.t('Trung bình'), level: 'medium' };
  return { score: 3, label: i18n.t('Mạnh'), level: 'strong' };
}
import i18n from '../i18n/index.js';
