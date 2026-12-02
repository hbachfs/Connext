import { Toaster } from 'sonner';
import { useUiStore } from '../../store/uiStore';
import { useTranslation } from 'react-i18next';

export default function ToastContainer() {
  const { t } = useTranslation();
  const resolvedTheme = useUiStore((s) => s.resolvedTheme);

  return (
    <Toaster
      className="cnx-sonner"
      theme={resolvedTheme}
      position="top-right"
      duration={3500}
      visibleToasts={5}
      offset={16}
      mobileOffset={16}
      richColors
      closeButton
      containerAriaLabel={t('Thông báo')}
      toastOptions={{ closeButtonAriaLabel: t('Đóng thông báo') }}
    />
  );
}
