import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as userApi from '../api/userApi';
import ChangePasswordPage from '../pages/ChangePasswordPage.jsx';
import ProtectedRoute from '../components/layout/ProtectedRoute.jsx';
import { useAuthStore } from '../store/authStore';

vi.mock('../api/userApi', () => ({
  changePassword: vi.fn(),
}));

function CurrentPath() {
  const location = useLocation();
  return <div data-testid="current-path">{location.pathname}</div>;
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<CurrentPath />} />
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route
          path="/chat"
          element={
            <ProtectedRoute>
              <CurrentPath />
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ChangePasswordPage', () => {
  beforeEach(() => {
    useAuthStore.setState({
      token: 'token',
      user: { id: 'u1', mustChangePassword: true },
      rememberMe: false,
    });
    vi.clearAllMocks();
  });

  it('sends users with a temporary password from the app to the change-password screen', () => {
    renderAt('/chat');
    expect(screen.getByRole('heading', { name: 'Change your password' })).toBeInTheDocument();
  });

  it('rejects a new password that breaks the backend password policy', async () => {
    const user = userEvent.setup();
    renderAt('/change-password');

    await user.type(screen.getByLabelText('Temporary password (from email)'), 'Temp#123');
    await user.type(screen.getByLabelText('New password'), 'password1');
    await user.type(screen.getByLabelText('Confirm password'), 'password1');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('at least 8 characters');
    expect(userApi.changePassword).not.toHaveBeenCalled();
  });

  it('changes the password, clears the flag and opens the chat', async () => {
    const user = userEvent.setup();
    userApi.changePassword.mockResolvedValue({});
    renderAt('/change-password');

    await user.type(screen.getByLabelText('Temporary password (from email)'), 'Temp#123');
    await user.type(screen.getByLabelText('New password'), 'NewPass#2026');
    await user.type(screen.getByLabelText('Confirm password'), 'NewPass#2026');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    await waitFor(() => expect(screen.getByTestId('current-path')).toHaveTextContent('/chat'));
    expect(userApi.changePassword).toHaveBeenCalledWith({
      currentPassword: 'Temp#123',
      newPassword: 'NewPass#2026',
    });
    expect(useAuthStore.getState().user.mustChangePassword).toBe(false);
  });
});
