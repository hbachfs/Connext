import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { toast } from './uiStore';
import i18n from '../i18n/index.js';

let warnedStorageFailure = false;

function warnStorageFailure(message) {
  if (warnedStorageFailure) return;
  warnedStorageFailure = true;
  toast.warning(message);
}

const authStorage = {
  getItem(name) {
    try {
      const sessionValue = sessionStorage.getItem(`${name}-session`);
      if (sessionValue) return sessionValue;
    } catch {
      warnStorageFailure(i18n.t('Không thể đọc phiên đăng nhập từ session storage'));
    }

    try {
      const rememberedValue = localStorage.getItem(`${name}-remembered`);
      if (rememberedValue) return rememberedValue;

      const legacyValue = localStorage.getItem(name);
      if (!legacyValue) return null;
      const legacyState = JSON.parse(legacyValue);
      if (legacyState?.state && typeof legacyState.state.rememberMe !== 'boolean') {
        legacyState.state.rememberMe = true;
        return JSON.stringify(legacyState);
      }
      return legacyValue;
    } catch {
      warnStorageFailure(i18n.t('Không thể đọc phiên đăng nhập đã ghi nhớ'));
      return null;
    }
  },

  setItem(name, value) {
    let rememberMe;
    try {
      rememberMe = JSON.parse(value)?.state?.rememberMe === true;
    } catch {
      warnStorageFailure(i18n.t('Không thể lưu phiên đăng nhập với dữ liệu hợp lệ'));
      return;
    }

    if (rememberMe) {
      try {
        sessionStorage.removeItem(`${name}-session`);
        localStorage.removeItem(name);
        localStorage.setItem(`${name}-remembered`, value);
      } catch {
        try {
          sessionStorage.setItem(`${name}-session`, value);
          warnStorageFailure(
            i18n.t('Không thể ghi nhớ phiên lâu dài; phiên chỉ còn trong tab này'),
          );
        } catch {
          warnStorageFailure(i18n.t('Không thể lưu phiên đăng nhập trên thiết bị này'));
        }
      }
      return;
    }

    try {
      localStorage.removeItem(`${name}-remembered`);
      localStorage.removeItem(name);
      sessionStorage.setItem(`${name}-session`, value);
    } catch {
      warnStorageFailure(i18n.t('Không thể lưu phiên đăng nhập cho tab hiện tại'));
    }
  },

  removeItem(name) {
    let failed = false;
    try {
      sessionStorage.removeItem(`${name}-session`);
    } catch {
      failed = true;
    }
    try {
      localStorage.removeItem(`${name}-remembered`);
      localStorage.removeItem(name);
    } catch {
      failed = true;
    }
    if (failed)
      warnStorageFailure(i18n.t('Không thể xóa hoàn toàn dữ liệu phiên khỏi trình duyệt'));
  },
};

export const useAuthStore = create(
  persist(
    (set) => ({
      token: null,
      user: null,
      rememberMe: false,
      setAuth: (token, user, rememberMe = false) => set({ token, user, rememberMe }),
      updateUser: (patch) => set((s) => ({ user: { ...s.user, ...patch } })),
      logout: () => set({ token: null, user: null, rememberMe: false }),
    }),
    {
      name: 'connext-auth',
      storage: createJSONStorage(() => authStorage),
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        rememberMe: state.rememberMe,
      }),
    },
  ),
);
