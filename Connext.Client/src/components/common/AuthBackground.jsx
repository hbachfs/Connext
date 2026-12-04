import ThemeToggle from './ThemeToggle.jsx';
import LanguageToggle from './LanguageToggle.jsx';

// Nền bong bóng cho các trang đăng nhập / đăng ký / quên mật khẩu
export default function AuthBackground({ children }) {
  return (
    <div className="auth-page">
      <div className="auth-theme-corner">
        <LanguageToggle />
        <ThemeToggle />
      </div>
      <div className="bubble b1" aria-hidden="true"></div>
      <div className="bubble b2" aria-hidden="true"></div>
      <div className="bubble b3" aria-hidden="true"></div>
      <div className="bubble b4" aria-hidden="true"></div>
      {children}
    </div>
  );
}
