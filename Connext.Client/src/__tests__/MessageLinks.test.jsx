import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MessageItem from '../components/chat/MessageItem.jsx';

describe('message links', () => {
  it('renders detected links safely with a new-tab security policy', () => {
    render(
      <MessageItem
        message={{
          id: 'message-1',
          type: 'text',
          content:
            'Visit https://example.com, www.example.net, example.org, and person@example.com',
          mine: false,
          time: '2026-11-29T09:05:00',
          reactions: [],
        }}
      />,
    );

    const link = screen.getByRole('link', { name: 'https://example.com' });
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'www.example.net' })).toHaveAttribute(
      'href',
      'https://www.example.net',
    );
    expect(screen.queryByRole('link', { name: 'example.org' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'person@example.com' })).not.toBeInTheDocument();
  });
});
