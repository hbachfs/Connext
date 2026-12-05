import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  connection: {
    state: 'Disconnected',
    start: vi.fn(),
    stop: vi.fn(),
    on: vi.fn(),
    onreconnected: vi.fn(),
    onreconnecting: vi.fn(),
    onclose: vi.fn(),
  },
  toastError: vi.fn(),
  setConnectionStatus: vi.fn(),
}));

vi.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: class {
    withUrl() {
      return this;
    }

    withAutomaticReconnect() {
      return this;
    }

    configureLogging() {
      return this;
    }

    build() {
      return mocks.connection;
    }
  },
  HubConnectionState: {
    Connected: 'Connected',
    Connecting: 'Connecting',
    Disconnecting: 'Disconnecting',
    Reconnecting: 'Reconnecting',
  },
  LogLevel: { Warning: 'Warning' },
}));

vi.mock('../store/uiStore', () => ({
  toast: {
    error: mocks.toastError,
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
  useUiStore: {
    getState: () => ({ setConnectionStatus: mocks.setConnectionStatus }),
  },
}));

vi.mock('../services/callService', () => ({ registerCallHandlers: vi.fn() }));
vi.mock('../services/notifications', () => ({ notifyBackgroundMessage: vi.fn() }));

import { useAuthStore } from '../store/authStore';
import { getConnection } from '../services/hub';
import { startConnection, stopConnection } from '../services/signalr';

describe('SignalR connection lifecycle', () => {
  beforeEach(() => {
    useAuthStore.setState({ token: 'test-token' });
    mocks.connection.state = 'Disconnected';
    mocks.connection.start.mockReset();
    mocks.connection.stop.mockReset();
    mocks.connection.on.mockReset();
    mocks.connection.onreconnected.mockReset();
    mocks.connection.onreconnecting.mockReset();
    mocks.connection.onclose.mockReset();
    mocks.toastError.mockReset();
    mocks.setConnectionStatus.mockReset();
  });

  afterEach(async () => {
    await stopConnection();
    useAuthStore.setState({ token: null });
  });

  it('does not report an error when cleanup stops a connection during negotiation', async () => {
    let rejectStart;
    mocks.connection.start.mockImplementation(() => {
      mocks.connection.state = 'Connecting';
      return new Promise((resolve, reject) => {
        rejectStart = reject;
      });
    });
    mocks.connection.stop.mockImplementation(async () => {
      mocks.connection.state = 'Disconnected';
      rejectStart(new Error('The connection was stopped during negotiation.'));
    });

    const startPromise = startConnection();
    await stopConnection();

    await expect(startPromise).resolves.toBe(false);
    expect(mocks.toastError).not.toHaveBeenCalled();
    expect(getConnection()).toBeNull();
  });
});
