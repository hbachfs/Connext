import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout.jsx';
import ProtectedRoute from './components/layout/ProtectedRoute.jsx';
import ErrorBoundary from './components/common/ErrorBoundary.jsx';
import ToastContainer from './components/common/ToastContainer.jsx';
import { toast } from './store/uiStore';
import { stopConnection } from './services/signalr';
import { resetCall } from './services/callService';
import { useTranslation } from 'react-i18next';

const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'));
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage.jsx'));
const ChatPage = lazy(() => import('./pages/ChatPage.jsx'));
const ContactsPage = lazy(() => import('./pages/ContactsPage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const UsersPage = lazy(() => import('./pages/UsersPage.jsx'));
const MediaDemo = lazy(() => import('./components/media/MediaDemo.jsx'));
const UiDemo = import.meta.env.DEV ? lazy(() => import('./components/dev/UiDemo.jsx')) : null;

function PageLoader() {
  const { t } = useTranslation();
  return (
    <div className="cnx-page-loader" role="status" aria-live="polite">
      <div className="spinner-border text-primary" aria-hidden="true"></div>
      <span>{t('Đang tải...')}</span>
    </div>
  );
}

function SessionExpiryHandler() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  useEffect(() => {
    const onExpired = () => {
      toast.warning(t('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'));
      resetCall();
      stopConnection().catch((error) =>
        toast.warning(error.message || t('Không thể đóng kết nối realtime')),
      );
      navigate('/login', { replace: true });
    };
    window.addEventListener('connext:session-expired', onExpired);
    return () => window.removeEventListener('connext:session-expired', onExpired);
  }, [navigate, t]);

  return null;
}

export default function App() {
  useTranslation();
  return (
    <ErrorBoundary>
      <SessionExpiryHandler />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/change-password" element={<ChangePasswordPage />} />
          <Route path="/media-demo" element={<MediaDemo />} />
          {import.meta.env.DEV && UiDemo && <Route path="/dev/ui-demo" element={<UiDemo />} />}

          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/home" element={<ChatPage />} />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/chat/:convId" element={<ChatPage />} />
            <Route path="/contacts" element={<ContactsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
      <ToastContainer />
    </ErrorBoundary>
  );
}
