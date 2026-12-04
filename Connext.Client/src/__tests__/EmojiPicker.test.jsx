import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import i18n from '../i18n/index.js';

vi.mock('emoji-picker-react/data/emojis-vi', () => ({
  default: { locale: 'vi', categories: {}, emojis: {} },
}));
vi.mock('emoji-picker-react', () => ({
  default: ({ emojiData, colorScheme, labels, onEmojiClick }) => (
    <div
      data-testid="emoji-picker-library"
      data-locale={emojiData?.locale ?? 'en'}
      data-custom-data={Boolean(emojiData)}
      data-scheme={colorScheme}
    >
      <span>{labels.searchLabel}</span>
      <button type="button" onClick={() => onEmojiClick({ emoji: '🧪' })}>
        choose emoji
      </button>
    </div>
  ),
}));

import EmojiPicker from '../components/chat/EmojiPicker.jsx';

describe('emoji picker integration', () => {
  it('uses the selected theme and locale dataset and returns the selected emoji', async () => {
    const onSelect = vi.fn();
    render(<EmojiPicker onSelect={onSelect} resolvedTheme="dark" />);

    const picker = await screen.findByTestId('emoji-picker-library');
    expect(picker).toHaveAttribute('data-locale', 'en');
    expect(picker).toHaveAttribute('data-custom-data', 'false');
    expect(picker).toHaveAttribute('data-scheme', 'dark');
    expect(screen.getByText('Search emojis')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'choose emoji' }));
    expect(onSelect).toHaveBeenCalledWith('🧪');
  });

  it('loads the Vietnamese emoji names and labels when the language changes', async () => {
    render(<EmojiPicker onSelect={vi.fn()} resolvedTheme="light" />);

    const picker = await screen.findByTestId('emoji-picker-library');
    expect(picker).toHaveAttribute('data-locale', 'en');

    await i18n.changeLanguage('vi');
    await waitFor(() =>
      expect(screen.getByTestId('emoji-picker-library')).toHaveAttribute('data-locale', 'vi'),
    );
    expect(screen.getByTestId('emoji-picker-library')).toHaveAttribute('data-custom-data', 'true');
    expect(screen.getByText('Tìm emoji')).toBeInTheDocument();
  });
});
