import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import vi from './locales/vi.json';

function getInitialLanguage() {
  try {
    const saved = localStorage.getItem('connext-language');
    if (saved === 'en' || saved === 'vi') return saved;
  } catch {
    // Language selection still works for the current page if storage is unavailable.
  }
  return navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'vi';
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    vi: { translation: vi },
  },
  lng: getInitialLanguage(),
  fallbackLng: 'vi',
  keySeparator: false,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
  try {
    localStorage.setItem('connext-language', language);
  } catch {
    // The selected language remains active until the page is closed.
  }
});

document.documentElement.lang = i18n.language;

export default i18n;
