import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const axios = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('../api/axiosClient', () => ({ default: { get: axios.get } }));

import { acquireConversationFileUrl, releaseConversationFileUrl } from '../api/mediaApi.js';

describe('authenticated media URL lifecycle', () => {
  let originalCreateObjectURL;
  let originalRevokeObjectURL;

  beforeEach(() => {
    originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn().mockReturnValue('blob:media-url'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    axios.get.mockReset().mockResolvedValue({ data: new Blob(['image']) });
  });

  afterEach(() => {
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
    } else {
      delete URL.createObjectURL;
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
    } else {
      delete URL.revokeObjectURL;
    }
  });

  it('revokes a released image URL immediately after the final reference closes', async () => {
    await acquireConversationFileUrl('conversation-immediate', 'file-1');
    await acquireConversationFileUrl('conversation-immediate', 'file-1');

    releaseConversationFileUrl('conversation-immediate', 'file-1', { immediate: true });
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();

    releaseConversationFileUrl('conversation-immediate', 'file-1', { immediate: true });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:media-url');
  });

  it('revokes an in-flight image URL immediately if its last reference closes', async () => {
    let resolveRequest;
    axios.get.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );

    const urlPromise = acquireConversationFileUrl('conversation-pending', 'file-2');
    releaseConversationFileUrl('conversation-pending', 'file-2', { immediate: true });
    resolveRequest({ data: new Blob(['image']) });

    await expect(urlPromise).resolves.toBe('blob:media-url');
    await Promise.resolve();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:media-url');
  });
});
