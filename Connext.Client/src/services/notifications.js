import { useUiStore } from '../store/uiStore';
import i18n from '../i18n/index.js';

function canNotifyInBackground() {
  return (
    typeof document !== 'undefined' &&
    !(document.visibilityState === 'visible' && document.hasFocus()) &&
    useUiStore.getState().notificationsEnabled &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted'
  );
}

function openConversationOnClick(notification, conversationId) {
  notification.onclick = () => {
    window.focus();
    window.location.assign(`/chat/${encodeURIComponent(conversationId)}`);
    notification.close();
  };
}

export function notifyBackgroundMessage(message, conversation) {
  if (!canNotifyInBackground() || conversation?.muted) {
    return;
  }

  const notification = new Notification(conversation?.name || i18n.t('Tin nhắn mới'), {
    body: String(message.content || i18n.t('Bạn có một tin nhắn mới')).slice(0, 180),
    tag: `connext-conversation-${conversation?.id ?? message.conversationId}`,
    silent: false,
  });
  openConversationOnClick(notification, message.conversationId);
}

export function notifyMissedCall(peer, conversationId) {
  if (!canNotifyInBackground() || conversationId == null) return;

  const notification = new Notification(i18n.t('Cuộc gọi nhỡ'), {
    body: i18n.t('Bạn đã bỏ lỡ cuộc gọi từ {{name}}', {
      name: peer?.name || i18n.t('Người dùng'),
    }),
    tag: `connext-missed-call-${conversationId}`,
    silent: false,
  });
  openConversationOnClick(notification, conversationId);
}
