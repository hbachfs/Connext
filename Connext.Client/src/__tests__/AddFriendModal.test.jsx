import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as friendApi from '../api/friendApi';
import AddFriendModal from '../components/modals/AddFriendModal.jsx';
import { useFriendStore } from '../store/friendStore';
import { useUiStore } from '../store/uiStore';

vi.mock('../api/friendApi', () => ({
  searchUserByPhone: vi.fn(),
  acceptFriendRequest: vi.fn(),
  sendFriendRequest: vi.fn(),
}));

describe('AddFriendModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUiStore.setState({ modal: 'addFriend' });
    useFriendStore.setState({
      friends: [],
      requests: [{ id: 'request-1', requestId: 'request-1', userId: 'user-1', name: 'Alex' }],
      sentRequests: [],
    });
  });

  it('lets the user accept a received request from phone search results', async () => {
    const user = userEvent.setup();
    friendApi.searchUserByPhone.mockResolvedValue({
      id: 'user-1',
      name: 'Alex',
      phone: '0912345678',
    });
    friendApi.acceptFriendRequest.mockResolvedValue({});
    render(<AddFriendModal />);

    await user.type(screen.getByRole('textbox', { name: 'Phone number' }), '0912345678');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await screen.findByText('Alex');
    await user.click(screen.getByRole('button', { name: 'Accept request' }));

    await waitFor(() => expect(friendApi.acceptFriendRequest).toHaveBeenCalledWith('request-1'));
    expect(useFriendStore.getState().friends).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'user-1' })]),
    );
  });
});
