import { format, isToday, isYesterday } from 'date-fns';
import { enUS, vi } from 'date-fns/locale';
import i18n from '../i18n/index.js';

// BE trả giờ UTC nhưng nhiều chỗ thiếu hậu tố "Z" (vd "2026-12-05T03:23:26.42"), trình duyệt sẽ
// hiểu nhầm là giờ địa phương và lệch 7 tiếng. Chuỗi ISO không có múi giờ thì coi là UTC.
export function toDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(value)) {
    return new Date(value + 'Z');
  }
  return new Date(value);
}

function getDateLocale() {
  return i18n.resolvedLanguage?.startsWith('vi') ? vi : enUS;
}

// Chuyển thời gian BE trả về (ISO string / Date / "HH:mm") thành "HH:mm"
export function formatTime(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{1,2}:\d{2}$/.test(value)) return value;
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return '';
  return format(d, 'HH:mm', { locale: getDateLocale() });
}

export function currentTime() {
  return new Date().toISOString();
}

// Trả về khóa ngày YYYY-MM-DD theo múi giờ local để gom tin nhắn theo ngày
export function getDateKey(value) {
  if (!value) return 'today';
  if (typeof value === 'string' && /^\d{1,2}:\d{2}$/.test(value)) {
    return format(new Date(), 'yyyy-MM-dd', { locale: getDateLocale() });
  }
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return 'today';
  return format(d, 'yyyy-MM-dd', { locale: getDateLocale() });
}

// Nhãn ngăn cách ngày: "Hôm nay", "Hôm qua", hoặc "dd/MM/yyyy"
export function formatDateDivider(value) {
  if (!value) return i18n.t('Hôm nay');
  if (typeof value === 'string' && /^\d{1,2}:\d{2}$/.test(value)) return i18n.t('Hôm nay');
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return i18n.t('Hôm nay');

  if (isToday(d)) return i18n.t('Hôm nay');
  if (isYesterday(d)) return i18n.t('Hôm qua');
  return format(d, 'dd/MM/yyyy', { locale: getDateLocale() });
}

// Giờ chi tiết khi rê chuột lên tin nhắn: "14:05 · 29/11/2026"
export function formatFullDateTime(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{1,2}:\d{2}$/.test(value)) {
    return i18n.t('{{time}} · Hôm nay', { time: value });
  }
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return '';
  return format(d, "HH:mm '·' dd/MM/yyyy", { locale: getDateLocale() });
}

// Kiểm tra 2 tin nhắn liên tiếp có cùng người gửi và gần nhau về thời gian (<= 5 phút) để gom nhóm
export function isSameSenderGroup(prevMsg, currMsg) {
  if (!prevMsg || !currMsg) return false;
  if (prevMsg.type === 'system' || currMsg.type === 'system') return false;
  if (getDateKey(prevMsg.time) !== getDateKey(currMsg.time)) return false;

  const sameSide = Boolean(prevMsg.mine) === Boolean(currMsg.mine);
  if (!sameSide) return false;

  if (prevMsg.senderId != null && currMsg.senderId != null) {
    if (!sameId(prevMsg.senderId, currMsg.senderId)) return false;
  } else if (
    prevMsg.senderName &&
    currMsg.senderName &&
    prevMsg.senderName !== currMsg.senderName
  ) {
    return false;
  }

  const t1 = toDate(prevMsg.time).getTime();
  const t2 = toDate(currMsg.time).getTime();
  if (!Number.isNaN(t1) && !Number.isNaN(t2)) {
    return Math.abs(t2 - t1) <= 5 * 60 * 1000;
  }
  return true;
}

// Giới hạn dung lượng & loại tệp đính kèm an toàn
export const MAX_IMAGE_SIZE = 15 * 1024 * 1024;
export const MAX_ATTACHMENT_SIZE = 100 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_BATCH = 10;
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);
const DOCUMENT_EXTENSIONS = new Set(['pdf', 'txt', 'docx', 'xlsx', 'pptx']);

export const ATTACHMENT_ACCEPT = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif'],
  'image/webp': ['.webp'],
  'video/mp4': ['.mp4'],
  'application/pdf': ['.pdf'],
  'text/plain': ['.txt'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
};

export function isImageAttachment(file) {
  const ext = (file?.name?.split('.').pop() || '').toLowerCase();
  return IMAGE_EXTENSIONS.has(ext);
}

export function validateAttachment(file) {
  if (!file) return i18n.t('Tệp không hợp lệ');
  const ext = (file.name?.split('.').pop() || '').toLowerCase();
  if (IMAGE_EXTENSIONS.has(ext)) {
    if (file.size > MAX_IMAGE_SIZE) {
      return i18n.t('Ảnh "{{name}}" vượt quá giới hạn 15MB', { name: file.name });
    }
    return '';
  }
  if (ext === 'mp4' || DOCUMENT_EXTENSIONS.has(ext)) {
    if (file.size > MAX_ATTACHMENT_SIZE) {
      return i18n.t('Tệp "{{name}}" vượt quá giới hạn 100MB', { name: file.name });
    }
    return '';
  }
  return i18n.t('Không hỗ trợ tệp định dạng .{{extension}}', { extension: ext || '?' });
}

export function formatFileSize(bytes = 0) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// "Hoạt động 5 phút trước"...
export function formatLastSeen(lastSeen) {
  if (!lastSeen) return i18n.t('Ngoại tuyến');
  const minutes = Math.floor((Date.now() - toDate(lastSeen).getTime()) / 60000);
  if (Number.isNaN(minutes)) return i18n.t('Ngoại tuyến');
  if (minutes < 1) return i18n.t('Vừa mới hoạt động');
  if (minutes < 60) return i18n.t('Hoạt động {{count}} phút trước', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return i18n.t('Hoạt động {{count}} giờ trước', { count: hours });
  return i18n.t('Hoạt động {{count}} ngày trước', { count: Math.floor(hours / 24) });
}

// Các màu avatar có sẵn trong CSS: '', 'dark', 'teal', 'green'
const AVATAR_CLASSES = ['', 'dark', 'teal', 'green'];

export function getAvatarLetter(item) {
  return item?.letter ?? (item?.name ? item.name.trim().charAt(0).toUpperCase() : '?');
}

export function getAvatarClass(item) {
  if (item?.avatarClass !== undefined) return item.avatarClass;
  const key = String(item?.id ?? item?.name ?? '');
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return AVATAR_CLASSES[hash % AVATAR_CLASSES.length];
}

export const sameId = (a, b) => a != null && b != null && String(a) === String(b);
