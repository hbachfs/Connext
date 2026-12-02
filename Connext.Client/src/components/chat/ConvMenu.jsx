// Menu "..." của mỗi hội thoại. menu = { conv, top, left }
import { useTranslation } from 'react-i18next';

export default function ConvMenu({ menu, onPin, onMute, onMarkUnread, onArchive, onDelete }) {
  const { t } = useTranslation();
  if (!menu?.conv) return null;
  const { conv, top, left } = menu;
  return (
    <div className="conv-menu" id="convMenu" role="menu" style={{ top, left }}>
      <button type="button" role="menuitem" onClick={() => onPin?.(conv)}>
        <i
          className={`bi ${conv.pinned ? 'bi-pin-angle-fill' : 'bi-pin-angle'} me-2`}
          aria-hidden="true"
        ></i>
        {t(conv.pinned ? 'Bỏ ghim hội thoại' : 'Ghim hội thoại')}
      </button>
      <button type="button" role="menuitem" onClick={() => onMute?.(conv)}>
        <i className={`bi ${conv.muted ? 'bi-bell' : 'bi-bell-slash'} me-2`} aria-hidden="true"></i>
        {t(conv.muted ? 'Bật thông báo' : 'Tắt thông báo')}
      </button>
      <button type="button" role="menuitem" onClick={() => onMarkUnread?.(conv)}>
        <i className="bi bi-envelope-exclamation me-2" aria-hidden="true"></i>
        {t('Đánh dấu chưa đọc')}
      </button>
      <button type="button" role="menuitem" onClick={() => onArchive?.(conv)}>
        <i
          className={`bi ${conv.archived ? 'bi-box-arrow-up' : 'bi-archive'} me-2`}
          aria-hidden="true"
        ></i>
        {t(conv.archived ? 'Bỏ lưu trữ' : 'Lưu trữ hội thoại')}
      </button>
      <button type="button" role="menuitem" className="danger" onClick={() => onDelete?.(conv)}>
        <i className="bi bi-trash me-2" aria-hidden="true"></i>
        {t('Xóa hội thoại')}
      </button>
    </div>
  );
}
