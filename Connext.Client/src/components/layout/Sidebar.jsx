import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { selectTotalUnread, useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { toast, useUiStore } from '../../store/uiStore';
import { stopConnection } from '../../services/signalr';
import * as authApi from '../../api/authApi';
import Avatar from '../common/Avatar.jsx';
import ThemeToggle from '../common/ThemeToggle.jsx';
import LanguageToggle from '../common/LanguageToggle.jsx';
import { useTranslation } from 'react-i18next';

export default function Sidebar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const totalUnread = useChatStore(selectTotalUnread);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const notificationsEnabled = useUiStore((s) => s.notificationsEnabled);
  const setNotificationsEnabled = useUiStore((s) => s.setNotificationsEnabled);
  const [notificationPermission, setNotificationPermission] = useState(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );

  useEffect(() => {
    document.title = totalUnread > 0 ? `(${totalUnread}) Connext Web` : 'Connext Web';
    return () => {
      document.title = 'Connext Web';
    };
  }, [totalUnread]);

  // Bấm ra ngoài hoặc nhấn Esc thì đóng menu cài đặt
  useEffect(() => {
    const onClick = (e) => {
      if (!e.target.closest('.sidebar-settings')) setMenuOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const isChat = pathname === '/chat' || pathname.startsWith('/chat/') || pathname === '/home';
  const isContacts = pathname === '/contacts';
  const isUsers = pathname === '/users';
  const isProfile = pathname === '/profile';
  const cls = (active) => (active ? 'sidebar-link active' : 'sidebar-link');

  const handleLogout = async () => {
    setMenuOpen(false);
    let serverUnreachable = false;
    try {
      await authApi.logout();
    } catch {
      serverUnreachable = true;
    }
    try {
      await stopConnection();
    } catch {
      serverUnreachable = true;
    }
    logout();
    toast[serverUnreachable ? 'warning' : 'info'](
      serverUnreachable
        ? t('Đã đăng xuất trên thiết bị; máy chủ chưa xác nhận kết thúc phiên.')
        : t('Đã đăng xuất'),
    );
    navigate('/login');
  };

  const handleNotificationToggle = async () => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      toast.info(t('Đã tắt thông báo trình duyệt'));
      return;
    }
    if (typeof Notification === 'undefined') {
      toast.error(t('Trình duyệt không hỗ trợ thông báo'));
      return;
    }

    try {
      const permission =
        Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission === 'granted') {
        setNotificationsEnabled(true);
        toast.success(t('Đã bật thông báo trình duyệt'));
      } else {
        toast.warning(
          permission === 'denied'
            ? t('Thông báo đang bị chặn trong cài đặt trình duyệt')
            : t('Bạn chưa cấp quyền thông báo'),
        );
      }
    } catch (error) {
      toast.error(error.message || t('Không thể bật thông báo trình duyệt'));
    }
  };

  const avatarItem = user
    ? {
        id: user.id ?? 'me',
        name: user.fullName ?? user.displayName ?? t('Tôi'),
        avatarUrl: user.avatarUrl,
      }
    : { id: 'me', name: 'C' };

  return (
    <aside className="app-sidebar" aria-label={t('Điều hướng chính')}>
      <div className="sidebar-top">
        <Link
          to="/chat"
          className={cls(isChat)}
          aria-label={t('Trò chuyện')}
          aria-current={isChat ? 'page' : undefined}
        >
          <img src="/assets/nav-chat.svg" width="28" alt="" aria-hidden="true" />
          <span className="sidebar-label">{t('Tin nhắn')}</span>
          {totalUnread > 0 && (
            <span
              className="nav-badge"
              aria-label={t('{{count}} tin chưa đọc', { count: totalUnread })}
            >
              {totalUnread > 99 ? '99+' : totalUnread}
            </span>
          )}
        </Link>

        <Link
          to="/contacts"
          className={cls(isContacts)}
          aria-label={t('Danh bạ')}
          aria-current={isContacts ? 'page' : undefined}
        >
          <img src="/assets/nav-contacts.svg" width="28" alt="" aria-hidden="true" />
          <span className="sidebar-label">{t('Danh bạ')}</span>
        </Link>

        <Link
          to="/users"
          className={cls(isUsers)}
          aria-label={t('Người dùng')}
          aria-current={isUsers ? 'page' : undefined}
        >
          <img src="/assets/nav-users.svg" width="28" alt="" aria-hidden="true" />
          <span className="sidebar-label">{t('Người dùng')}</span>
        </Link>

        <div className="sidebar-settings">
          <button
            type="button"
            className={cls(isProfile)}
            aria-label={t('Cài đặt và tài khoản')}
            aria-expanded={menuOpen}
            aria-controls="settingsMenu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <img src="/assets/nav-settings.svg" width="28" alt="" aria-hidden="true" />
            <span className="sidebar-label">{t('Tài khoản')}</span>
          </button>

          <div
            className={menuOpen ? 'settings-menu' : 'settings-menu hidden'}
            id="settingsMenu"
            role="menu"
          >
            <Link
              to="/profile"
              className="settings-item"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
            >
              <img src="/assets/menu-profile.svg" width="20" alt="" aria-hidden="true" />
              {t('Hồ sơ')}
            </Link>
            <button
              type="button"
              className="settings-item"
              role="menuitem"
              title={
                notificationPermission === 'denied'
                  ? t('Cho phép thông báo trong cài đặt của trình duyệt')
                  : undefined
              }
              onClick={handleNotificationToggle}
            >
              <i
                className={`bi ${notificationsEnabled ? 'bi-bell-slash' : 'bi-bell'}`}
                aria-hidden="true"
              />
              {notificationsEnabled
                ? t('Tắt thông báo')
                : notificationPermission === 'denied'
                  ? t('Thông báo bị chặn')
                  : t('Bật thông báo')}
            </button>
            <button
              type="button"
              className="settings-item danger"
              role="menuitem"
              onClick={handleLogout}
            >
              <img src="/assets/menu-logout.svg" width="20" alt="" aria-hidden="true" />
              {t('Đăng xuất')}
            </button>
          </div>
        </div>
      </div>

      <div className="sidebar-bottom">
        <LanguageToggle />
        <ThemeToggle className="sidebar-theme-btn" />
        <Link
          to="/profile"
          className="sidebar-avatar-link"
          aria-label={t('Hồ sơ cá nhân')}
          title={t('Hồ sơ cá nhân')}
        >
          <Avatar item={avatarItem} />
        </Link>
      </div>
    </aside>
  );
}
