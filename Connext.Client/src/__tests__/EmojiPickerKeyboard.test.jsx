import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import ChatPanel from '../components/chat/ChatPanel.jsx';
import { useCallStore } from '../store/callStore';
import { useChatStore } from '../store/chatStore';

vi.mock('../components/chat/EmojiPicker.jsx', () => ({
  default: () => <div data-testid="lazy-emoji-picker" />,
}));

const initialChatState = useChatStore.getState();
const initialCallState = useCallStore.getState();

beforeEach(() => {
  useChatStore.setState({
    currentConvId: 'emoji-test-conversation',
    conversations: [{ id: 'emoji-test-conversation', name: 'Test conversation', online: false }],
    messages: [],
    pinnedMessages: [],
    hasMore: false,
    isLoading: false,
    messagesError: null,
    loadStatus: null,
    messageStatus: null,
    replyTo: null,
    editingMessage: null,
    typingByConv: { 'emoji-test-conversation': [] },
    unreadWhileScrolled: 0,
  });
  useCallStore.setState({ status: 'idle' });
});

afterEach(() => {
  useChatStore.setState(initialChatState, true);
  useCallStore.setState(initialCallState, true);
});

describe('emoji picker keyboard interaction', () => {
  it('closes on Escape and returns focus to the message composer', async () => {
    render(
      <MemoryRouter>
        <ChatPanel onOpenImage={vi.fn()} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Insert emoji' }));
    expect(await screen.findByTestId('lazy-emoji-picker')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByTestId('lazy-emoji-picker')).not.toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Enter a message' })).toHaveFocus();
    });
  });
});
