import { describe, expect, it } from 'vitest';
import { getMembers } from '../api/chatApi.js';

describe('chat API placeholders', () => {
  it('surfaces the missing group-members endpoint instead of a success-shaped null', async () => {
    await expect(getMembers('conversation-1')).rejects.toThrow(
      "The backend doesn't provide a group-members endpoint yet",
    );
  });
});
