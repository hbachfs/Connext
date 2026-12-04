import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { toast as sonnerToast } from 'sonner';
import ToastContainer from '../components/common/ToastContainer.jsx';
import { toast } from '../store/uiStore.js';

describe('Sonner toast UI', () => {
  afterEach(() => {
    sonnerToast.dismiss();
  });

  it('announces notifications and provides a localized close control', async () => {
    render(<ToastContainer />);
    toast.success('Saved successfully');

    expect(await screen.findByText('Saved successfully')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /^Notifications/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dismiss notification' })).toBeInTheDocument();
  });
});
