import { create } from 'zustand';
import { toast as sonnerToast } from 'sonner';

const THEME_STORAGE_KEY = 'connext-theme';
const NOTIFICATIONS_STORAGE_KEY = 'connext-notifications';

function getSystemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredThemePreference() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // Bỏ qua lỗi localStorage ở môi trường bị hạn chế
  }
  return 'system';
}

function resolveTheme(preference) {
  return preference === 'system' ? getSystemTheme() : preference;
}

function readNotificationsPreference() {
  try {
    return localStorage.getItem(NOTIFICATIONS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function applyThemeToDocument(preference) {
  const resolved = resolveTheme(preference);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme = resolved;
  }
  return resolved;
}

const initialPref = readStoredThemePreference();
const initialResolved = applyThemeToDocument(initialPref);

// Quản lý modal, theme sáng/tối và trạng thái thông báo toàn cục
export const useUiStore = create((set, get) => ({
  modal: null, // null | 'addFriend' | 'addGroup' | ...
  modalData: null,
  themePreference: initialPref, // 'light' | 'dark' | 'system'
  resolvedTheme: initialResolved, // 'light' | 'dark'
  notificationsEnabled: readNotificationsPreference(),
  connectionStatus: 'connected',

  openModal: (name, modalData = null) => set({ modal: name, modalData }),
  closeModal: () => set({ modal: null, modalData: null }),

  setTheme: (preference) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // ignore
    }
    const resolved = applyThemeToDocument(preference);
    set({ themePreference: preference, resolvedTheme: resolved });
  },

  toggleTheme: () => {
    const next = get().resolvedTheme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },

  syncSystemTheme: () => {
    if (get().themePreference !== 'system') return;
    const resolved = applyThemeToDocument('system');
    set({ resolvedTheme: resolved });
  },

  setNotificationsEnabled: (enabled) => {
    try {
      localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, String(Boolean(enabled)));
    } catch {
      // Lựa chọn chỉ ảnh hưởng thiết bị hiện tại nếu trình duyệt không cho lưu.
    }
    set({ notificationsEnabled: Boolean(enabled) });
  },

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
}));

// Lắng nghe thay đổi prefers-color-scheme của hệ điều hành khi đang chọn 'system'
if (typeof window !== 'undefined' && window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => useUiStore.getState().syncSystemTheme();
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
}

// Tiện ích gọi nhanh từ mọi nơi (store, service, component)
export const toast = {
  success: (message, duration = 3500) =>
    message ? sonnerToast.success(message, { duration }) : null,
  error: (message, duration = 3500) => (message ? sonnerToast.error(message, { duration }) : null),
  info: (message, duration = 3500) => (message ? sonnerToast.info(message, { duration }) : null),
  warning: (message, duration = 3500) =>
    message ? sonnerToast.warning(message, { duration }) : null,
};
