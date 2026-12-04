import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../api/authApi';
import LoginPage from '../pages/LoginPage.jsx';
import { useAuthStore } from '../store/authStore';

vi.mock('../api/authApi', () => ({
  login: vi.fn(),
}));

function CurrentPath() {
  const location = useLocation();
  return <div data-testid="current-path">{location.pathname}</div>;
}

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/chat" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    useAuthStore.setState({ token: null, user: null, rememberMe: false });
    vi.clearAllMocks();
  });

  it('shows field validation and does not call the API for invalid input', async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByRole('textbox', { name: 'Phone number' }), '123');
    await user.type(screen.getByLabelText('Password'), 'x');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/phone number/i);
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('normalizes the phone, remembers the session, and navigates after login', async () => {
    const user = userEvent.setup();
    authApi.login.mockResolvedValue({
      token: 'test-token',
      user: { id: 'user-1', displayName: 'Test User' },
    });
    renderLogin();

    await user.type(screen.getByRole('textbox', { name: 'Phone number' }), '0912 345 678');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('checkbox', { name: 'Remember me on this device' }));
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(screen.getByTestId('current-path')).toHaveTextContent('/chat'));
    expect(authApi.login).toHaveBeenCalledWith({ phone: '0912345678', password: 'secret' });
    expect(useAuthStore.getState()).toMatchObject({
      token: 'test-token',
      rememberMe: true,
      user: { id: 'user-1' },
    });
  });
});
