import { beforeEach, describe, expect, it, vi } from 'vitest';
import axiosClient from '../api/axiosClient';
import { getMessages } from '../api/chatApi';
import { toApiMessageType } from '../api/mappers';

vi.mock('../api/axiosClient', () => ({
  default: { get: vi.fn() },
}));

const rawMessage = (id) => ({
  id,
  conversationId: 'conv-1',
  senderId: 'u1',
  senderName: 'An',
  type: 'Text',
  content: `message ${id}`,
  createdAt: '2026-12-04T09:00:00Z',
});

describe('getMessages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads the paged { items, hasMore, nextCursor } response and sends before', async () => {
    axiosClient.get.mockResolvedValue({
      data: { items: [rawMessage('m1'), rawMessage('m2')], hasMore: true, nextCursor: 'm1' },
    });

    const page = await getMessages('conv-1', 20, 'm9');

    expect(axiosClient.get).toHaveBeenCalledWith('/Conversations/conv-1/messages', {
      params: { pageSize: 20, before: 'm9' },
    });
    expect(page.items.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toBe('m1');
  });

  it('still accepts the old plain array response as a single page', async () => {
    axiosClient.get.mockResolvedValue({ data: [rawMessage('m1'), rawMessage('m2')] });

    const page = await getMessages('conv-1', 20);

    expect(axiosClient.get).toHaveBeenCalledWith('/Conversations/conv-1/messages', {
      params: { pageSize: 20 },
    });
    expect(page.items.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(page.hasMore).toBe(false);
  });

  it('reads the numeric message type the backend sends (0 = Text, 1 = Image)', async () => {
    axiosClient.get.mockResolvedValue({
      data: {
        items: [
          { ...rawMessage('m1'), type: 0 },
          { ...rawMessage('m2'), type: 1 },
        ],
        hasMore: false,
        nextCursor: null,
      },
    });

    const page = await getMessages('conv-1', 20);

    expect(page.items.map((m) => m.type)).toEqual(['text', 'image']);
  });
});

describe('toApiMessageType', () => {
  it('sends the enum number so the hub can bind MessageType', () => {
    expect(toApiMessageType('text')).toBe(0);
    expect(toApiMessageType('image')).toBe(1);
    expect(toApiMessageType('file')).toBe(2);
  });
});
