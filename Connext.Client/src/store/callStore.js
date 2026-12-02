import { create } from 'zustand';

const initial = {
  status: 'idle', // 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active' | 'ended'
  callType: 'audio', // 'audio' | 'video'
  convId: null,
  recipientId: null,
  peer: null, // { id, name, avatarUrl? } người đang gọi / được gọi
  muted: false,
  cameraOff: false,
  screenSharing: false,
  connectionQuality: 'unknown',
  startedAt: null, // thời điểm bắt đầu nói chuyện (để đếm giờ)
  endReason: '',
  localStream: null,
  remoteStream: null,
};

export const useCallStore = create((set) => ({
  ...initial,
  begin: ({ status, callType, convId, recipientId, peer }) =>
    set({ ...initial, status, callType, convId, recipientId, peer }),
  setCallType: (callType) => set({ callType }),
  setStatus: (status) => set({ status }),
  setActive: () =>
    set((s) => (s.status === 'active' ? s : { status: 'active', startedAt: Date.now() })),
  setLocalStream: (localStream) => set({ localStream }),
  setRemoteStream: (remoteStream) => set({ remoteStream }),
  setMuted: (muted) => set({ muted }),
  setCameraOff: (cameraOff) => set({ cameraOff }),
  setScreenSharing: (screenSharing) => set({ screenSharing }),
  setConnectionQuality: (connectionQuality) => set({ connectionQuality }),
  setEnded: (endReason) =>
    set({
      status: 'ended',
      endReason,
      localStream: null,
      remoteStream: null,
      screenSharing: false,
      connectionQuality: 'unknown',
    }),
  reset: () => set({ ...initial }),
}));
