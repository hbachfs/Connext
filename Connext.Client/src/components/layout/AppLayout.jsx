import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import AddFriendModal from '../modals/AddFriendModal.jsx';
import AddGroupModal from '../modals/AddGroupModal.jsx';
import CallModal from '../common/CallModal.jsx';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useFriendStore } from '../../store/friendStore';
import { toast, useUiStore } from '../../store/uiStore';
import { startConnection, stopConnection } from '../../services/signalr';
import { resetCall } from '../../services/callService';
import { useTranslation } from 'react-i18next';

// Khung chung của các trang sau đăng nhập: sidebar + thanh tiêu đề + nội dung trang
export default function AppLayout() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const loadConversations = useChatStore((s) => s.loadConversations);
  const loadFriends = useFriendStore((s) => s.loadFriends);
  const connectionStatus = useUiStore((s) => s.connectionStatus);
  const setConnectionStatus = useUiStore((s) => s.setConnectionStatus);
  const [retryingConnection, setRetryingConnection] = useState(false);

  useEffect(() => {
    loadConversations();
    loadFriends();
    startConnection();
    return () => {
      resetCall();
      stopConnection();
    };
  }, [loadConversations, loadFriends]);

  useEffect(() => {
    const handleOffline = () => setConnectionStatus('offline');
    const handleOnline = async () => {
      setConnectionStatus('reconnecting');
      try {
        await startConnection();
      } catch (error) {
        toast.error(error.message || t('Không thể kết nối lại máy chủ realtime'));
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [setConnectionStatus, t]);

  const retryConnection = async () => {
    if (retryingConnection) return;
    setRetryingConnection(true);
    try {
      await startConnection();
    } catch (error) {
      toast.error(error.message || t('Không thể kết nối realtime'));
    } finally {
      setRetryingConnection(false);
    }
  };

  return (
    <>
      <div className="app-shell">
        <Sidebar />
        <div className="app-body">
          <div className="titlebar">{user?.fullName ? `CWF - ${user.fullName}` : 'CWF'}</div>
          {connectionStatus !== 'connected' && (
            <div
              className={`connection-banner ${connectionStatus}`}
              role="status"
              aria-live="polite"
            >
              <span>
                <i className="bi bi-wifi-off" aria-hidden="true" />
                {connectionStatus === 'offline'
                  ? t('Bạn đang ngoại tuyến')
                  : connectionStatus === 'reconnecting'
                    ? t('Đang kết nối lại máy chủ realtime...')
                    : t('Mất kết nối realtime')}
              </span>
              {connectionStatus !== 'offline' && (
                <button
                  type="button"
                  className="btn-link"
                  disabled={retryingConnection}
                  onClick={retryConnection}
                >
                  {retryingConnection ? t('Đang thử...') : t('Thử lại')}
                </button>
              )}
            </div>
          )}
          <Outlet />
        </div>
      </div>
      <AddFriendModal />
      <AddGroupModal />
      <CallModal />
    </>
  );
}
