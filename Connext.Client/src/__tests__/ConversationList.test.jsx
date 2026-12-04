import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import ConversationList from '../components/chat/ConversationList.jsx';
import { useChatStore } from '../store/chatStore';

describe('ConversationList', () => {
  beforeEach(() => {
    useChatStore.setState({
      conversations: [
        { id: 'read-1', name: 'Read conversation', unread: 0, lastMessage: { content: 'Hello' } },
        { id: 'unread-1', name: 'Unread conversation', unread: 2, lastMessage: { content: 'Hi' } },
      ],
      conversationsLoading: false,
      conversationsError: null,
      filter: 'all',
      keepVisibleId: null,
      currentConvId: null,
    });
  });

  it('filters the list to conversations with unread messages', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ConversationList onOpenMenu={() => {}} />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Unread (2)' }));

    expect(screen.getByText('Unread conversation')).toBeInTheDocument();
    expect(screen.queryByText('Read conversation')).not.toBeInTheDocument();
  });
});
