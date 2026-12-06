import * as ContextMenuPrimitive from '@radix-ui/react-context-menu';
import { useTranslation } from 'react-i18next';

const MENU_ITEMS = [
  ['reply', 'bi-reply', 'Trả lời tin nhắn'],
  ['copy', 'bi-clipboard', 'Sao chép'],
  ['forward', 'bi-forward', 'Chuyển tiếp'],
  ['pin', 'bi-pin-angle', 'Ghim tin nhắn'],
  ['recall', 'bi-arrow-counterclockwise', 'Thu hồi'],
  ['delete', 'bi-trash', 'Xóa phía mình'],
];

export default function MessageContextMenu({
  message,
  children,
  onReply,
  onCopy,
  onForward,
  onTogglePin,
  onRecall,
  onDeleteForMe,
}) {
  const { t } = useTranslation();

  if (message.type === 'system') return children;

  const handlers = {
    reply: onReply,
    copy: onCopy,
    forward: onForward,
    pin: onTogglePin,
    recall: onRecall,
    delete: onDeleteForMe,
  };

  return (
    <ContextMenuPrimitive.Root>
      <ContextMenuPrimitive.Trigger asChild>
        <div
          className="cnx-message-context-trigger"
          role="group"
          tabIndex={0}
          aria-label={t('Mở thao tác tin nhắn với {{name}}', {
            name: message.senderName || t('Tin nhắn'),
          })}
        >
          {children}
        </div>
      </ContextMenuPrimitive.Trigger>
      <ContextMenuPrimitive.Portal>
        <ContextMenuPrimitive.Content
          className="cnx-message-context-content"
          sideOffset={4}
          collisionPadding={10}
        >
          {MENU_ITEMS.map(([action, icon, key]) => {
            if (action === 'recall' && !message.mine) return null;
            const label = action === 'pin' && message.pinned ? t('Bỏ ghim') : t(key);
            return (
              <ContextMenuPrimitive.Item
                key={action}
                className={`cnx-message-context-item ${action === 'recall' || action === 'delete' ? 'is-danger' : ''}`}
                onSelect={() => handlers[action]?.(message)}
              >
                <i className={`bi ${icon}`} aria-hidden="true"></i>
                {label}
              </ContextMenuPrimitive.Item>
            );
          })}
        </ContextMenuPrimitive.Content>
      </ContextMenuPrimitive.Portal>
    </ContextMenuPrimitive.Root>
  );
}
