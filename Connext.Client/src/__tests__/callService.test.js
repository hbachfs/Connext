import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { invoke, isConnected } from '../services/hub.js';
import { registerCallHandlers, resetCall, startCall } from '../services/callService.js';
import { HUB_EVENT, HUB_METHOD } from '../services/hubEvents.js';
import { useCallStore } from '../store/callStore.js';
import { useChatStore } from '../store/chatStore.js';
import { notifyMissedCall } from '../services/notifications.js';
import * as chatApi from '../api/chatApi';
import { useAuthStore } from '../store/authStore';
import { useFriendStore } from '../store/friendStore';

vi.mock('../api/chatApi', () => ({
  getOrCreateDirectConversation: vi.fn(),
}));

vi.mock('../services/hub.js', () => ({
  invoke: vi.fn(),
  isConnected: vi.fn(),
}));

vi.mock('../services/notifications.js', () => ({
  notifyMissedCall: vi.fn(),
}));

describe('call service', () => {
  let mediaDescriptor;

  beforeEach(() => {
    vi.clearAllMocks();
    isConnected.mockReturnValue(true);
    useCallStore.getState().reset();
    useChatStore.setState({ conversations: [{ id: 'conv-1', name: 'Alex' }] });
    const audioTrack = { enabled: true, stop: vi.fn() };
    const stream = {
      getTracks: () => [audioTrack],
      getAudioTracks: () => [audioTrack],
      getVideoTracks: () => [],
    };
    mediaDescriptor = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });
    class MockPeerConnection {
      constructor(configuration) {
        this.configuration = configuration;
        this.addTrack = vi.fn();
        this.close = vi.fn();
      }
    }
    vi.stubGlobal('RTCPeerConnection', MockPeerConnection);
    invoke.mockImplementation((method) =>
      method === HUB_METHOD.getIceServers
        ? Promise.resolve([{ urls: 'stun:example.test' }])
        : Promise.resolve(),
    );
  });

  afterEach(() => {
    resetCall();
    vi.unstubAllGlobals();
    if (mediaDescriptor) {
      Object.defineProperty(navigator, 'mediaDevices', mediaDescriptor);
    } else {
      delete navigator.mediaDevices;
    }
  });

  it('starts a 1:1 call using mocked media devices and WebRTC', async () => {
    await startCall({ id: 'conv-1', recipientId: 'user-1' }, 'audio');

    expect(useCallStore.getState()).toMatchObject({
      status: 'outgoing',
      callType: 'audio',
      convId: 'conv-1',
      recipientId: 'user-1',
      peer: { name: 'Alex' },
    });
    expect(invoke).toHaveBeenCalledWith(HUB_METHOD.getIceServers, 'conv-1');
    expect(invoke).toHaveBeenCalledWith(HUB_METHOD.inviteCall, 'conv-1', 'user-1');
  });

  it('finds the recipient from the other person’s messages when the API sends no recipientId', async () => {
    useAuthStore.setState({ user: { id: 'me' } });
    useChatStore.setState({
      messages: [
        { id: 'm1', conversationId: 'conv-1', senderId: 'me' },
        { id: 'm2', conversationId: 'conv-1', senderId: 'user-2' },
      ],
    });

    await startCall({ id: 'conv-1', name: 'Alex' }, 'audio');

    expect(invoke).toHaveBeenCalledWith(HUB_METHOD.inviteCall, 'conv-1', 'user-2');
    expect(chatApi.getOrCreateDirectConversation).not.toHaveBeenCalled();
  });

  it('finds the recipient from a friend with the conversation name, confirmed by the API', async () => {
    useAuthStore.setState({ user: { id: 'me' } });
    useChatStore.setState({ messages: [] });
    useFriendStore.setState({
      friends: [
        { id: 'user-9', name: 'Someone else' },
        { id: 'user-3', name: 'Alex' },
      ],
    });
    chatApi.getOrCreateDirectConversation.mockResolvedValue({ id: 'conv-1' });

    await startCall({ id: 'conv-1', name: 'Alex' }, 'audio');

    expect(chatApi.getOrCreateDirectConversation).toHaveBeenCalledTimes(1);
    expect(chatApi.getOrCreateDirectConversation).toHaveBeenCalledWith('user-3');
    expect(invoke).toHaveBeenCalledWith(HUB_METHOD.inviteCall, 'conv-1', 'user-3');
  });

  it('notifies about a missed call with the caller and conversation', () => {
    const handlers = new Map();
    useCallStore.getState().begin({
      status: 'outgoing',
      callType: 'audio',
      convId: 'conv-1',
      recipientId: 'user-1',
      peer: { id: 'user-1', name: 'Alex' },
    });
    registerCallHandlers({
      on: (event, handler) => handlers.set(event, handler),
    });

    handlers.get(HUB_EVENT.callNoAnswer)('conv-1', 'user-1');

    expect(notifyMissedCall).toHaveBeenCalledWith({ id: 'user-1', name: 'Alex' }, 'conv-1');
    expect(useCallStore.getState().status).toBe('ended');
  });

  it('stops ringing without ending the call when it was answered in another tab', async () => {
    const handlers = new Map();
    registerCallHandlers({
      on: (event, handler) => handlers.set(event, handler),
    });
    handlers.get(HUB_EVENT.callIncoming)('conv-1', 'user-1');
    expect(useCallStore.getState().status).toBe('incoming');

    await handlers.get(HUB_EVENT.offer)('conv-1', 'user-1', { type: 'offer', sdp: '' });

    expect(useCallStore.getState().status).toBe('idle');
    expect(invoke).not.toHaveBeenCalledWith(HUB_METHOD.endCall, 'conv-1', 'user-1');
  });
});
