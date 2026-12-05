import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as chatApi from '../api/chatApi';
import { PAGE_SIZE, useChatStore } from '../store/chatStore';

vi.mock('../api/chatApi', () => ({
  getMessages: vi.fn(),
  getPinnedMessages: vi.fn(),
  getMembers: vi.fn(),
}));

describe('chat store', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chatApi.getPinnedMessages.mockResolvedValue([]);
    useChatStore.setState({
      conversations: [],
      currentConvId: null,
      messages: [],
      oldestId: null,
      hasMore: true,
      isLoading: false,
      messagesError: null,
      unreadWhileScrolled: 0,
    });
  });

  it('loads the newest message page as soon as a conversation opens', async () => {
    chatApi.getMessages.mockResolvedValue({
      items: [{ id: 'msg-1', content: 'hello', mine: false }],
      hasMore: false,
      nextCursor: 'msg-1',
    });

    await act(async () => useChatStore.getState().openConversation('conv-1'));

    expect(chatApi.getMessages).toHaveBeenCalledWith('conv-1', PAGE_SIZE, null);
    expect(useChatStore.getState().messages.map((message) => message.id)).toEqual(['msg-1']);
  });

  it('loads one backend-supported message page and deduplicates messages', async () => {
    useChatStore.setState({ currentConvId: 'conv-1' });
    chatApi.getMessages.mockResolvedValue({
      items: [
        { id: 'msg-1', content: 'first', mine: false },
        { id: 'msg-2', content: 'second', mine: true, status: 'seen' },
      ],
      hasMore: false,
      nextCursor: 'msg-1',
    });

    await act(async () => useChatStore.getState().loadOlder());
    await act(async () => useChatStore.getState().loadOlder());

    expect(chatApi.getMessages).toHaveBeenCalledTimes(1);
    expect(chatApi.getMessages).toHaveBeenCalledWith('conv-1', PAGE_SIZE, null);
    expect(useChatStore.getState().messages.map((message) => message.id)).toEqual([
      'msg-1',
      'msg-2',
    ]);
    expect(useChatStore.getState().hasMore).toBe(false);
  });

  it('loads older messages with the before cursor and prepends them', async () => {
    useChatStore.setState({ currentConvId: 'conv-1' });
    chatApi.getMessages
      .mockResolvedValueOnce({
        items: [
          { id: 'msg-3', content: 'third', mine: false },
          { id: 'msg-4', content: 'fourth', mine: false },
        ],
        hasMore: true,
        nextCursor: 'msg-3',
      })
      .mockResolvedValueOnce({
        items: [
          { id: 'msg-1', content: 'first', mine: false },
          { id: 'msg-2', content: 'second', mine: false },
        ],
        hasMore: false,
        nextCursor: null,
      });

    await act(async () => useChatStore.getState().loadOlder());
    expect(useChatStore.getState().hasMore).toBe(true);

    await act(async () => useChatStore.getState().loadOlder());

    expect(chatApi.getMessages).toHaveBeenLastCalledWith('conv-1', PAGE_SIZE, 'msg-3');
    expect(useChatStore.getState().messages.map((message) => message.id)).toEqual([
      'msg-1',
      'msg-2',
      'msg-3',
      'msg-4',
    ]);
    expect(useChatStore.getState().hasMore).toBe(false);
  });

  it('keeps outgoing messages optimistic and marks failed sends retryable', () => {
    useChatStore.setState({
      currentConvId: 'conv-1',
      conversations: [{ id: 'conv-1', unread: 0 }],
    });

    const message = useChatStore.getState().addMyMessage({ content: 'Hello' });
    useChatStore.getState().markMessageFailed(message.id, 'Offline');

    expect(useChatStore.getState().messages[0]).toMatchObject({
      content: 'Hello',
      mine: true,
      status: 'failed',
      sendError: 'Offline',
    });
  });

  it('increments unread and promotes the conversation when a routed message arrives', () => {
    useChatStore.setState({
      conversations: [
        { id: 'conv-1', name: 'First', unread: 0, lastMessage: { time: '2025-01-01' } },
        { id: 'conv-2', name: 'Second', unread: 0, lastMessage: { time: '2025-01-02' } },
      ],
    });

    act(() =>
      useChatStore.getState().receiveMessage('conv-1', {
        id: 'msg-1',
        content: 'New message',
        mine: false,
      }),
    );

    expect(useChatStore.getState().conversations[0]).toMatchObject({
      id: 'conv-1',
      unread: 1,
      lastMessage: { content: 'New message' },
    });
  });

  it('ignores a message that cannot be routed to a conversation', () => {
    useChatStore.setState({
      conversations: [{ id: 'conv-1', unread: 0 }],
    });

    act(() =>
      useChatStore.getState().receiveMessage(undefined, { id: 'msg-1', content: 'Unrouted' }),
    );

    expect(useChatStore.getState().conversations[0].unread).toBe(0);
    expect(useChatStore.getState().messages).toEqual([]);
  });

  it('uses members embedded in the conversation when the dedicated endpoint is missing', async () => {
    const members = [{ id: 'user-1', name: 'Alex', role: 'Admin' }];
    useChatStore.setState({
      currentConvId: 'conv-1',
      conversations: [{ id: 'conv-1', members }],
    });
    chatApi.getMembers.mockRejectedValue(new Error('Endpoint unavailable'));

    await act(async () => useChatStore.getState().loadConvMembers('conv-1'));

    expect(useChatStore.getState().currentConvMembers).toEqual(members);
    expect(useChatStore.getState().currentConvMembersError).toBeNull();
  });
});
