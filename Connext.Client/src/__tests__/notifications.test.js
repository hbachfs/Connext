import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyMissedCall } from '../services/notifications.js';
import { useUiStore } from '../store/uiStore.js';

const initialNotificationsEnabled = useUiStore.getState().notificationsEnabled;
let visibilityDescriptor;
let originalHasFocus;
let createdNotifications;

function installNotificationMock(permission = 'granted') {
  function NotificationMock(title, options) {
    this.title = title;
    this.options = options;
    this.close = vi.fn();
    createdNotifications.push(this);
  }
  NotificationMock.permission = permission;
  vi.stubGlobal('Notification', NotificationMock);
}

beforeEach(() => {
  createdNotifications = [];
  visibilityDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
  originalHasFocus = document.hasFocus;
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  document.hasFocus = vi.fn(() => false);
  useUiStore.setState({ notificationsEnabled: true });
  installNotificationMock();
});

afterEach(() => {
  vi.unstubAllGlobals();
  useUiStore.setState({ notificationsEnabled: initialNotificationsEnabled });
  if (visibilityDescriptor) {
    Object.defineProperty(document, 'visibilityState', visibilityDescriptor);
  } else {
    delete document.visibilityState;
  }
  document.hasFocus = originalHasFocus;
});

describe('missed-call browser notifications', () => {
  it('notifies in the background with the caller and conversation link', () => {
    notifyMissedCall({ name: 'Alex' }, 'conversation-1');

    expect(createdNotifications).toHaveLength(1);
    expect(createdNotifications[0]).toMatchObject({
      title: 'Missed call',
      options: {
        body: 'You missed a call from Alex',
        tag: 'connext-missed-call-conversation-1',
        silent: false,
      },
    });
  });

  it('does not notify without the enabled preference or browser permission', () => {
    useUiStore.setState({ notificationsEnabled: false });
    notifyMissedCall({ name: 'Alex' }, 'conversation-1');

    useUiStore.setState({ notificationsEnabled: true });
    installNotificationMock('denied');
    notifyMissedCall({ name: 'Alex' }, 'conversation-1');

    expect(createdNotifications).toHaveLength(0);
  });
});
