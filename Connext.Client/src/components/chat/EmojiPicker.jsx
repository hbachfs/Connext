import { useEffect, useState } from 'react';
import Picker from 'emoji-picker-react';
import { useTranslation } from 'react-i18next';

const localeDataLoaders = {
  vi: () => import('emoji-picker-react/data/emojis-vi'),
};

export default function EmojiPicker({ onSelect, resolvedTheme }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage?.startsWith('vi') ? 'vi' : 'en';
  const [localeState, setLocaleState] = useState({ language: null, data: null, error: false });
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    if (language === 'en') {
      setLocaleState({ language, data: null, error: false });
      return undefined;
    }

    let active = true;
    setLocaleState({ language, data: null, error: false });

    localeDataLoaders
      .vi()
      .then(({ default: data }) => {
        if (active) setLocaleState({ language, data, error: false });
      })
      .catch(() => {
        if (active) setLocaleState({ language, data: null, error: true });
      });

    return () => {
      active = false;
    };
  }, [language, loadAttempt]);

  const isReady =
    language === 'en' || (localeState.language === language && Boolean(localeState.data));
  const loadError = localeState.language === language && localeState.error;

  if (!isReady) {
    return (
      <div
        className="emoji-picker-popover emoji-picker-state"
        role="dialog"
        aria-label={t('Chọn biểu tượng cảm xúc')}
      >
        <span role={loadError ? 'alert' : 'status'}>
          {t(loadError ? 'Không thể tải dữ liệu emoji' : 'Đang tải...')}
        </span>
        {loadError && (
          <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
            {t('Thử lại')}
          </button>
        )}
      </div>
    );
  }

  return (
    <Picker
      id="emoji-picker"
      aria-label={t('Chọn biểu tượng cảm xúc')}
      className="emoji-picker-popover"
      colorScheme={resolvedTheme}
      emojiData={language === 'vi' ? localeState.data : undefined}
      onEmojiClick={({ emoji }) => onSelect(emoji)}
      autoFocusSearch={false}
      lazyLoadEmojis
      previewConfig={{ showPreview: false }}
      width="min(340px, calc(100vw - 24px))"
      height="min(400px, calc(100dvh - 180px))"
      labels={{
        searchPlaceholder: t('Tìm emoji'),
        searchLabel: t('Tìm emoji'),
        searchClear: t('Xóa tìm kiếm'),
        searchResultsNone: t('Không tìm thấy emoji'),
        searchResultsOne: t('Tìm thấy 1 emoji'),
        searchResultsMany: t('Tìm thấy %n emoji'),
        categoryNavigation: t('Điều hướng danh mục emoji'),
        reactions: t('Phản ứng emoji'),
        expandReactions: t('Mở rộng phản ứng emoji'),
        loading: t('Đang tải emoji...'),
        loadingError: t('Không thể tải dữ liệu emoji'),
        retryLoading: t('Thử lại'),
        skinToneNeutral: t('Màu da mặc định'),
        skinToneLight: t('Màu da sáng'),
        skinToneMediumLight: t('Màu da sáng vừa'),
        skinToneMedium: t('Màu da trung bình'),
        skinToneMediumDark: t('Màu da tối vừa'),
        skinToneDark: t('Màu da tối'),
      }}
    />
  );
}
