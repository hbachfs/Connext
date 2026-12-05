import axios from 'axios';
import { useAuthStore } from '../store/authStore';

// Chuẩn hóa baseURL để luôn trỏ đúng /api dù .env cấu hình có hay không có hậu tố /api
function normalizeBaseUrl(rawUrl) {
  const defaultUrl = import.meta.env.PROD ? '/api' : 'http://localhost:5232/api';
  const base = (rawUrl || defaultUrl).replace(/\/+$/, '');
  return base.endsWith('/api') ? base : `${base}/api`;
}

const axiosClient = axios.create({
  baseURL: normalizeBaseUrl(import.meta.env.VITE_API_URL),
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

let sessionExpiryHandled = false;

// Tự gắn token vào mọi request
axiosClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (/\/auth\/login$/i.test(config.url || '')) sessionExpiryHandled = false;
  return config;
});

// Backend chưa có refresh token: hết hạn phiên thì xóa auth state, báo App điều hướng mượt.
axiosClient.interceptors.response.use(
  (res) => res,
  (error) => {
    const url = error.config?.url || '';
    const isAuthenticationEndpoint =
      /\/auth\/(login|register|logout|forgot-password|verify-otp|reset-password)$/i.test(url);
    // BE trả 403 kèm code này khi tài khoản còn dùng mật khẩu tạm; ProtectedRoute sẽ chuyển sang màn đổi mật khẩu
    if (
      error.response?.status === 403 &&
      error.response?.data?.code === 'password_change_required' &&
      useAuthStore.getState().token
    ) {
      useAuthStore.getState().updateUser({ mustChangePassword: true });
    }
    if (error.response?.status === 401 && !isAuthenticationEndpoint) {
      const hadToken = Boolean(useAuthStore.getState().token);
      if (hadToken && !sessionExpiryHandled) {
        sessionExpiryHandled = true;
        useAuthStore.getState().logout();
        error.sessionExpired = true;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('connext:session-expired'));
        }
      } else if (sessionExpiryHandled) {
        error.sessionExpired = true;
      }
    }
    return Promise.reject(error);
  },
);

export default axiosClient;
