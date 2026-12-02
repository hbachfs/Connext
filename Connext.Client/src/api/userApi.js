import axiosClient from './axiosClient';
import { normalizeUser } from './authApi';
import i18n from '../i18n/index.js';

// GET /api/users?page=&pageSize=&search= — danh sách người dùng (trừ chính mình), có phân trang
// BE trả về { items: [{ id, displayName, avatarUrl, isOnline }], page, pageSize, totalCount }
export async function getUsers({ page = 1, pageSize = 20, search = '' } = {}) {
  const params = { page, pageSize };
  if (search.trim()) params.search = search.trim();
  const { data } = await axiosClient.get('/users', { params });
  return {
    items: (data?.items ?? []).map((u) => ({
      id: u.id,
      name: u.displayName ?? '',
      avatarUrl: u.avatarUrl ?? '',
      online: u.isOnline === true,
    })),
    page: data?.page ?? page,
    pageSize: data?.pageSize ?? pageSize,
    totalCount: data?.totalCount ?? 0,
  };
}

// GET /api/users/me
export async function getProfile() {
  const { data } = await axiosClient.get('/users/me');
  return normalizeUser(data);
}

// PUT /api/users/me — body: { displayName, email?, avatarUrl? }
export async function updateProfile({ fullName, displayName, email, avatarUrl }) {
  const payload = {
    displayName: displayName ?? fullName,
  };
  if (email?.trim()) payload.email = email.trim();
  if (avatarUrl) {
    let parsed;
    try {
      parsed = new URL(avatarUrl);
    } catch {
      throw new Error(i18n.t('Ảnh đại diện phải có URL tuyệt đối'));
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(i18n.t('Ảnh đại diện phải có URL tuyệt đối'));
    }
    payload.avatarUrl = avatarUrl;
  }
  const { data } = await axiosClient.put('/users/me', payload);
  return normalizeUser(data) ?? payload;
}

// TODO(API): Swagger hiện chỉ nhận avatarUrl trong PUT /api/users/me, chưa có endpoint upload avatar riêng.
// Khi BE bổ sung endpoint upload avatar thì bỏ comment và trả về { avatarUrl }.
// Input: File (ảnh đại diện) | Output: { avatarUrl: string }
export async function uploadAvatar(file) {
  void file;
  // const form = new FormData();
  // form.append('file', file);
  // const { data } = await axiosClient.post('/users/me/avatar', form, {
  //   headers: { 'Content-Type': 'multipart/form-data' },
  // });
  // return data; // { avatarUrl }
  throw new Error(i18n.t('Backend chưa có API tải ảnh đại diện lên'));
}

// PUT /api/users/me/password — body: { currentPassword, newPassword }
export async function changePassword({ currentPassword, newPassword }) {
  const { data } = await axiosClient.put('/users/me/password', {
    currentPassword,
    newPassword,
  });
  return data;
}

// TODO(API): Lấy danh sách phiên/thiết bị đang đăng nhập.
// Input: none | Output: Array<{ id, deviceName, lastActiveAt, current }>
export async function getActiveSessions() {
  // const { data } = await axiosClient.get('/users/me/sessions');
  // return data;
  throw new Error(i18n.t('Backend chưa có API liệt kê thiết bị đang đăng nhập'));
}

// TODO(API): Thu hồi một phiên đăng nhập.
// Input: sessionId | Output: 204 No Content
export async function revokeSession(sessionId) {
  void sessionId;
  // await axiosClient.delete(`/users/me/sessions/${sessionId}`);
  throw new Error(i18n.t('Backend chưa có API thu hồi thiết bị đăng nhập'));
}

// TODO(API): Xóa tài khoản sau xác nhận mật khẩu.
// Input: { currentPassword } | Output: 204 No Content
export async function deleteAccount({ currentPassword }) {
  void currentPassword;
  // await axiosClient.delete('/users/me', { data: { currentPassword } });
  throw new Error(i18n.t('Backend chưa có API xóa tài khoản'));
}

// TODO(API): Lấy cấu hình quyền riêng tư của tài khoản.
// Input: none | Output: { onlineVisibility, whoCanMessage, whoCanCall }
export async function getPrivacySettings() {
  // const { data } = await axiosClient.get('/users/me/privacy');
  // return data;
  throw new Error(i18n.t('Backend chưa có API tải cài đặt quyền riêng tư'));
}

// TODO(API): Lưu cấu hình quyền riêng tư.
// Input: { onlineVisibility, whoCanMessage, whoCanCall } | Output: saved settings
export async function updatePrivacySettings(settings) {
  void settings;
  // const { data } = await axiosClient.put('/users/me/privacy', settings);
  // return data;
  throw new Error(i18n.t('Backend chưa có API lưu cài đặt quyền riêng tư'));
}
