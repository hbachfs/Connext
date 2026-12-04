import axiosClient from './axiosClient';
import { mapAuthResponse } from './mappers';

// Chuẩn hóa user từ nhiều dạng payload BE có thể trả về
export function normalizeUser(raw) {
  if (!raw) return null;
  const fullName = raw.displayName ?? raw.fullName ?? '';
  const phone = raw.phoneNumber ?? raw.phone ?? '';
  return {
    ...raw,
    id: raw.id ?? raw.userId,
    fullName,
    displayName: raw.displayName ?? fullName,
    phone,
    phoneNumber: raw.phoneNumber ?? phone,
  };
}

// POST /api/Auth/login — body: { phoneNumber, password }
export async function login({ phone, phoneNumber, password }) {
  const { data } = await axiosClient.post('/Auth/login', {
    phoneNumber: phoneNumber ?? phone,
    password,
  });
  return mapAuthResponse(data);
}

// POST /api/Auth/register — body: { email, phoneNumber, displayName }
// BE tự tạo mật khẩu tạm và gửi qua email; trả về { phoneNumber, initialPasswordSentByEmail, message }
export async function register({ fullName, displayName, phone, phoneNumber, email }) {
  const { data } = await axiosClient.post('/Auth/register', {
    displayName: displayName ?? fullName,
    phoneNumber: phoneNumber ?? phone,
    email: email.trim(),
  });
  return data;
}

// POST /api/auth/forgot-password — body: { email }
export async function sendResetCode(email) {
  const { data } = await axiosClient.post('/auth/forgot-password', { email });
  return data;
}

// POST /api/auth/verify-otp — body: { email, code }
export async function verifyResetCode({ email, code }) {
  const { data } = await axiosClient.post('/auth/verify-otp', { email, code });
  return { token: data?.token };
}

// POST /api/auth/reset-password — body: { token, newPassword }
export async function resetPassword({ token, newPassword }) {
  const { data } = await axiosClient.post('/auth/reset-password', { token, newPassword });
  return data;
}

// POST /api/Auth/logout
export async function logout() {
  await axiosClient.post('/Auth/logout');
}
