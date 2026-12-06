import { beforeEach, describe, expect, it, vi } from 'vitest';
import axiosClient from '../api/axiosClient';
import { getMembers } from '../api/chatApi.js';

vi.mock('../api/axiosClient', () => ({
  default: { get: vi.fn() },
}));

describe('chat API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads group members from the backend and maps them for the UI', async () => {
    axiosClient.get.mockResolvedValue({
      data: [
        { userId: 'u1', displayName: 'An', avatarUrl: null, role: 'Admin', isOnline: true },
        { userId: 'u2', displayName: 'Binh', avatarUrl: null, role: 'Member', isOnline: false },
      ],
    });

    const members = await getMembers('conversation-1');

    expect(axiosClient.get).toHaveBeenCalledWith('/Conversations/conversation-1/members');
    expect(members).toMatchObject([
      { id: 'u1', name: 'An', role: 'Admin', online: true },
      { id: 'u2', name: 'Binh', role: 'Member', online: false },
    ]);
  });
});
