import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as userApi from '../api/userApi';
import * as friendApi from '../api/friendApi';
import UsersPage from '../pages/UsersPage.jsx';
import { useFriendStore } from '../store/friendStore';

vi.mock('../api/userApi', () => ({
  getUsers: vi.fn(),
}));

vi.mock('../api/friendApi', () => ({
  getFriends: vi.fn(),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <UsersPage />
    </MemoryRouter>,
  );
}

describe('UsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFriendStore.setState({ friends: [], onlineStatuses: {} });
    friendApi.getFriends.mockResolvedValue([{ id: 'u2', name: 'Bao' }]);
  });

  it('lists users from the backend with their online state and friendship', async () => {
    userApi.getUsers.mockResolvedValue({
      items: [
        { id: 'u1', name: 'An', avatarUrl: '', online: true },
        { id: 'u2', name: 'Bao', avatarUrl: '', online: false },
      ],
      totalCount: 2,
    });
    renderPage();

    expect(await screen.findByText('An')).toBeInTheDocument();
    expect(screen.getByText('Bao')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Offline')).toBeInTheDocument();
    expect(await screen.findByText('Friends')).toBeInTheDocument();
    expect(userApi.getUsers).toHaveBeenCalledWith({ page: 1, pageSize: 20, search: '' });
  });

  it('searches on the backend after the user stops typing', async () => {
    const user = userEvent.setup();
    userApi.getUsers.mockResolvedValue({ items: [], totalCount: 0 });
    renderPage();

    await user.type(screen.getByRole('textbox', { name: 'Search users' }), 'An');

    await waitFor(() =>
      expect(userApi.getUsers).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, search: 'An' }),
    );
    expect(await screen.findByText('No matching users')).toBeInTheDocument();
  });

  it('updates the displayed presence when a live status event arrives', async () => {
    userApi.getUsers.mockResolvedValue({
      items: [{ id: 'u1', name: 'An', avatarUrl: '', online: false }],
      totalCount: 1,
    });
    renderPage();

    expect(await screen.findByText('Offline')).toBeInTheDocument();

    act(() => useFriendStore.getState().setOnline('u1', true));

    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('asks the backend for the next page', async () => {
    const user = userEvent.setup();
    userApi.getUsers.mockResolvedValue({
      items: [{ id: 'u1', name: 'An', avatarUrl: '', online: false }],
      totalCount: 45,
    });
    renderPage();

    await user.click(await screen.findByRole('link', { name: 'Next page' }));

    await waitFor(() =>
      expect(userApi.getUsers).toHaveBeenLastCalledWith({ page: 2, pageSize: 20, search: '' }),
    );
    expect(await screen.findByText('Page 2/3')).toBeInTheDocument();
  });
});
