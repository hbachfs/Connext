import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CallModal from '../components/common/CallModal.jsx';
import { hangUp, rejectCall, resetCall } from '../services/callService.js';
import { useCallStore } from '../store/callStore.js';

vi.mock('../services/callService.js', () => ({
  acceptCall: vi.fn(),
  getConnectionQuality: vi.fn().mockResolvedValue('good'),
  hangUp: vi.fn(),
  rejectCall: vi.fn(),
  resetCall: vi.fn(),
  selectCallDevice: vi.fn(),
  toggleCamera: vi.fn(),
  toggleMute: vi.fn(),
  toggleScreenShare: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  useCallStore.setState({
    status: 'incoming',
    callType: 'audio',
    peer: { id: 'peer-1', name: 'Alex' },
    muted: false,
    cameraOff: false,
    screenSharing: false,
    connectionQuality: 'unknown',
    startedAt: null,
    endReason: '',
    localStream: null,
    remoteStream: null,
  });
});

afterEach(() => {
  useCallStore.getState().reset();
});

describe('call modal keyboard accessibility', () => {
  it('traps focus and rejects an incoming call on Escape', async () => {
    render(<CallModal />);

    const decline = screen.getByRole('button', { name: 'Decline' });
    const answer = screen.getByRole('button', { name: 'Answer call' });
    await waitFor(() => expect(decline).toHaveFocus());

    fireEvent.keyDown(decline, { key: 'Tab', shiftKey: true });
    expect(answer).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(rejectCall).toHaveBeenCalledOnce();
  });

  it('ends an active call on Escape', () => {
    useCallStore.setState({ status: 'connecting' });
    render(<CallModal />);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(hangUp).toHaveBeenCalledOnce();
    expect(resetCall).not.toHaveBeenCalled();
  });
});
