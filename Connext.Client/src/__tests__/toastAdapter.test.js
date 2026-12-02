import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

import { toast as sonnerToast } from 'sonner';
import { toast } from '../store/uiStore.js';

describe('toast adapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps the existing severity/message API and default duration', () => {
    toast.success('Saved');
    toast.error('Failed', 5000);
    toast.warning('');

    expect(sonnerToast.success).toHaveBeenCalledWith('Saved', { duration: 3500 });
    expect(sonnerToast.error).toHaveBeenCalledWith('Failed', { duration: 5000 });
    expect(sonnerToast.warning).not.toHaveBeenCalled();
  });
});
