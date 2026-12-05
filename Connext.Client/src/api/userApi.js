import axiosClient from './axiosClient';
import { normalizeUser } from './authApi';
import i18n from '../i18n/index.js';
import { formatFullDateTime } from '../utils/format';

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

// PUT /api/users/me/avatar (multipart/form-data, field: file) → { avatarUrl }
// BE nhận JPG/PNG/GIF/WEBP tối đa 5 MB; avatarUrl dạng /api/users/{id}/avatar/{file}, cần token để xem.
export async function uploadAvatar(file) {
  const form = new FormData();
  // Truyền tên file để BE đọc được đuôi .png/.jpg (ảnh nén là Blob, không có tên)
  form.append('file', file, file.name);
  const { data } = await axiosClient.put('/users/me/avatar', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data; // { avatarUrl }
}

// PUT /api/users/me/password — body: { currentPassword, newPassword }
export async function changePassword({ currentPassword, newPassword }) {
  const { data } = await axiosClient.put('/users/me/password', {
    currentPassword,
    newPassword,
  });
  return data;
}

// GET /api/users/me/sessions — các thiết bị đang đăng nhập (current = thiết bị này)
export async function getActiveSessions() {
  const { data } = await axiosClient.get('/users/me/sessions');
  return (Array.isArray(data) ? data : []).map((session) => ({
    ...session,
    lastActiveAt: formatFullDateTime(session.lastActiveAt),
  }));
}

// DELETE /api/users/me/sessions/{sessionId} — đăng xuất thiết bị đó (token của nó hết dùng được)
export async function revokeSession(sessionId) {
  await axiosClient.delete(`/users/me/sessions/${sessionId}`);
}

// DELETE /api/users/me — body: { currentPassword }
export async function deleteAccount({ currentPassword }) {
  await axiosClient.delete('/users/me', { data: { currentPassword } });
}

// GET /api/users/me/privacy — { onlineVisibility, whoCanMessage, whoCanCall }: Everyone | Friends | Nobody
export async function getPrivacySettings() {
  const { data } = await axiosClient.get('/users/me/privacy');
  return data;
}

// PUT /api/users/me/privacy — lưu và trả lại cài đặt đã lưu
export async function updatePrivacySettings(settings) {
  const { data } = await axiosClient.put('/users/me/privacy', settings);
  return data;
}
