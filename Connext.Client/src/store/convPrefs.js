// Tùy chọn hội thoại lưu ngay trên trình duyệt (localStorage), tách riêng theo từng tài khoản.
// BE chưa có API ghim / tắt thông báo / đánh dấu chưa đọc / lưu trữ / xóa hội thoại,
// nên FE tự nhớ các lựa chọn này. Khi BE bổ sung API thì chỉ cần đổi các hàm trong chatApi.js.
import { useAuthStore } from './authStore';
import { toDate } from '../utils/format';

const EMPTY = { pinned: [], muted: [], archived: [], unread: [], deleted: {} };

function storageKey() {
  const userId = useAuthStore.getState().user?.id;
  return userId ? `connext-conv-prefs:${userId}` : null;
}

export function readConvPrefs() {
  const key = storageKey();
  if (!key) return { ...EMPTY };
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    return { ...EMPTY, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return { ...EMPTY };
  }
}

function writeConvPrefs(prefs) {
  const key = storageKey();
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // Trình duyệt chặn localStorage: lựa chọn chỉ còn tới khi tải lại trang
  }
}

function toggleInList(list, convId, on) {
  const id = String(convId);
  const others = list.filter((item) => item !== id);
  return on ? [...others, id] : others;
}

// field: 'pinned' | 'muted' | 'archived' | 'unread'
export function setConvFlag(field, convId, on) {
  const prefs = readConvPrefs();
  writeConvPrefs({ ...prefs, [field]: toggleInList(prefs[field], convId, on) });
}

// "Xóa hội thoại" phía mình: ẩn hội thoại và các tin cũ hơn thời điểm xóa.
// Có tin nhắn mới sau đó thì hội thoại hiện lại, chỉ với các tin mới (giống Zalo).
export function markConvDeleted(convId) {
  const prefs = readConvPrefs();
  writeConvPrefs({
    ...prefs,
    deleted: { ...prefs.deleted, [String(convId)]: new Date().toISOString() },
    pinned: toggleInList(prefs.pinned, convId, false),
    archived: toggleInList(prefs.archived, convId, false),
    unread: toggleInList(prefs.unread, convId, false),
  });
}

export function getDeletedAt(convId) {
  const value = readConvPrefs().deleted[String(convId)];
  return value ? toDate(value).getTime() : null;
}

// Tin có từ trước lúc người dùng xóa hội thoại thì không hiện lại
export function isBeforeDeletion(convId, time) {
  const deletedAt = getDeletedAt(convId);
  if (deletedAt == null || !time) return false;
  return toDate(time).getTime() <= deletedAt;
}

// Gắn các lựa chọn đã lưu vào danh sách hội thoại tải từ BE
export function applyConvPrefs(conversations) {
  const prefs = readConvPrefs();
  const has = (list, id) => list.includes(String(id));
  return conversations
    .filter((c) => {
      const deletedAt = prefs.deleted[String(c.id)];
      if (!deletedAt) return true;
      const lastTime = c.lastMessage?.time;
      return Boolean(lastTime) && toDate(lastTime).getTime() > toDate(deletedAt).getTime();
    })
    .map((c) => ({
      ...c,
      pinned: has(prefs.pinned, c.id),
      muted: has(prefs.muted, c.id),
      archived: has(prefs.archived, c.id),
      unread: has(prefs.unread, c.id) ? Math.max(1, c.unread || 0) : c.unread,
    }));
}
