import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '../i18n/index.js';
import {
  ATTACHMENT_ACCEPT,
  formatDateDivider,
  formatFullDateTime,
  getDateKey,
  validateAttachment,
} from '../utils/format.js';

describe('date formatting', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses localized today/yesterday labels and the established numeric date format', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 29, 12, 0));
    await i18n.changeLanguage('en');

    expect(formatDateDivider(new Date(2026, 10, 29, 9, 5))).toBe('Today');
    expect(formatDateDivider(new Date(2026, 10, 28, 9, 5))).toBe('Yesterday');
    expect(formatDateDivider(new Date(2026, 10, 27, 9, 5))).toBe('27/11/2026');
    expect(formatFullDateTime(new Date(2026, 10, 28, 14, 5))).toBe('14:05 · 28/11/2026');
    expect(getDateKey(new Date(2026, 10, 29, 9, 5))).toBe('2026-11-29');

    await i18n.changeLanguage('vi');
    expect(formatDateDivider(new Date(2026, 10, 29, 9, 5))).toBe('Hôm nay');
  });
});

describe('attachment validation', () => {
  it('accepts supported formats and enforces the image and file size limits', () => {
    expect(ATTACHMENT_ACCEPT['image/jpeg']).toContain('.jpg');
    expect(ATTACHMENT_ACCEPT['video/mp4']).toContain('.mp4');
    expect(validateAttachment({ name: 'photo.gif', size: 15 * 1024 * 1024 })).toBe('');
    expect(validateAttachment({ name: 'clip.mp4', size: 100 * 1024 * 1024 })).toBe('');
    expect(validateAttachment({ name: 'photo.png', size: 15 * 1024 * 1024 + 1 })).toBeTruthy();
    expect(validateAttachment({ name: 'report.pdf', size: 100 * 1024 * 1024 + 1 })).toBeTruthy();
    expect(validateAttachment({ name: 'archive.zip', size: 1 })).toBeTruthy();
  });
});
