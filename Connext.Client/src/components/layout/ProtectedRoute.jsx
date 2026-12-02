import { Navigate } from 'react-router-dom';
import { REQUIRE_AUTH } from '../../config';
import { useAuthStore } from '../../store/authStore';

export default function ProtectedRoute({ children }) {
  const token = useAuthStore((s) => s.token);
  const mustChangePassword = useAuthStore((s) => s.user?.mustChangePassword === true);
  if (REQUIRE_AUTH && !token) return <Navigate to="/login" replace />;
  // BE chặn mọi API (403) cho tới khi đổi mật khẩu tạm, nên đưa người dùng sang màn đổi mật khẩu
  if (token && mustChangePassword) return <Navigate to="/change-password" replace />;
  return children;
}
