import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { forwardRef, useImperativeHandle } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import ChatPanel from '../components/chat/ChatPanel.jsx';
import { useCallStore } from '../store/callStore';
import { useChatStore } from '../store/chatStore';

vi.mock('react-virtuoso', () => ({
  Virtuoso: forwardRef(function MockVirtuoso(props, ref) {
    useImperativeHandle(ref, () => ({ scrollToIndex: vi.fn() }));
    return (
      <div
        data-testid="virtualized-message-list"
        data-first-item-index={props.firstItemIndex}
        data-follow-at-bottom={String(props.followOutput(true))}
        data-follow-away-from-bottom={String(props.followOutput(false))}
      >
        {props.data.map((message, offset) => (
          <div key={message.id}>{props.itemContent(props.firstItemIndex + offset, message)}</div>
        ))}
        <button type="button" onClick={() => props.atBottomStateChange(false)}>
          Simulate reading older messages
        </button>
        <button type="button" onClick={() => props.atBottomStateChange(true)}>
          Simulate reaching latest message
        </button>
      </div>
    );
  }),
}));

const initialChatState = useChatStore.getState();
const initialCallState = useCallStore.getState();

const message = (id, mine = false) => ({
  id,
  content: `Message ${id}`,
  type: 'text',
  time: '2026-11-29T12:00:00Z',
  mine,
  senderId: mine ? 'me' : 'friend',
  senderName: mine ? 'Me' : 'Friend',
});

beforeEach(() => {
  useChatStore.setState({
    currentConvId: 'virtualized-conversation',
    conversations: [{ id: 'virtualized-conversation', name: 'Test conversation', online: false }],
    messages: [message('message-2'), message('message-3')],
    pinnedMessages: [],
    hasMore: false,
    isLoading: false,
    messagesError: null,
    loadStatus: null,
    messageStatus: null,
    replyTo: null,
    editingMessage: null,
    typingByConv: { 'virtualized-conversation': [] },
    unreadWhileScrolled: 0,
  });
  useCallStore.setState({ status: 'idle' });
});

afterEach(() => {
  useChatStore.setState(initialChatState, true);
  useCallStore.setState(initialCallState, true);
});

function renderChat() {
  return render(
    <MemoryRouter>
      <ChatPanel onOpenImage={vi.fn()} />
    </MemoryRouter>,
  );
}

describe('virtualized chat messages', () => {
  it('uses the virtual index to preserve position when older messages are prepended', async () => {
    renderChat();

    expect(screen.getByTestId('virtualized-message-list')).toHaveAttribute(
      'data-first-item-index',
      '100000',
    );

    act(() => {
      useChatStore.setState((state) => ({
        messages: [message('message-1'), ...state.messages],
      }));
    });

    await waitFor(() => {
      expect(screen.getByTestId('virtualized-message-list')).toHaveAttribute(
        'data-first-item-index',
        '99999',
      );
    });
  });

  it('only follows new messages at the bottom and counts incoming messages while scrolled up', async () => {
    renderChat();

    const list = screen.getByTestId('virtualized-message-list');
    expect(list).toHaveAttribute('data-follow-at-bottom', 'smooth');
    expect(list).toHaveAttribute('data-follow-away-from-bottom', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Simulate reading older messages' }));
    act(() => {
      useChatStore.setState((state) => ({
        messages: [...state.messages, message('message-4')],
      }));
    });

    expect(useChatStore.getState().unreadWhileScrolled).toBe(1);
    expect(
      screen.getByRole('button', { name: 'Scroll to the latest message' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Simulate reaching latest message' }));
    await waitFor(() => {
      expect(useChatStore.getState().unreadWhileScrolled).toBe(0);
      expect(
        screen.queryByRole('button', { name: 'Scroll to the latest message' }),
      ).not.toBeInTheDocument();
    });
  });
});
