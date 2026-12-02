import { useUiStore } from '../../store/uiStore';
import { useTranslation } from 'react-i18next';

export default function ThemeToggle({ className = '', showLabel = false }) {
  const { t } = useTranslation();
  const resolvedTheme = useUiStore((s) => s.resolvedTheme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      className={`cnx-theme-toggle ${className}`.trim()}
      onClick={toggleTheme}
      aria-label={t(isDark ? 'Switch to light mode' : 'Switch to dark mode')}
      title={t(isDark ? 'Light mode' : 'Dark mode')}
    >
      <i className={`bi ${isDark ? 'bi-sun-fill' : 'bi-moon-stars-fill'}`} aria-hidden="true"></i>
      {showLabel && <span>{t(isDark ? 'Sáng' : 'Tối')}</span>}
    </button>
  );
}
