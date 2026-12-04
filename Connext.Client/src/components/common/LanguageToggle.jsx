import { useTranslation } from 'react-i18next';

export default function LanguageToggle({ className = '' }) {
  const { i18n, t } = useTranslation();
  const nextLanguage = i18n.resolvedLanguage === 'en' ? 'vi' : 'en';

  return (
    <button
      type="button"
      className={`cnx-language-toggle ${className}`.trim()}
      onClick={() => i18n.changeLanguage(nextLanguage)}
      aria-label={t(nextLanguage === 'en' ? 'Switch to English' : 'Switch to Vietnamese')}
      title={t(nextLanguage === 'en' ? 'Switch to English' : 'Switch to Vietnamese')}
    >
      {nextLanguage.toUpperCase()}
    </button>
  );
}
