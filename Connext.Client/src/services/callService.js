import { RING_TIMEOUT_MS } from '../config';
import * as chatApi from '../api/chatApi';
import { useAuthStore } from '../store/authStore';
import { useCallStore } from '../store/callStore';
import { useChatStore } from '../store/chatStore';
import { useFriendStore } from '../store/friendStore';
import { toast } from '../store/uiStore';
import { getErrorMessage } from '../utils/error';
import { sameId } from '../utils/format';
import { invoke, isConnected } from './hub';
import { HUB_EVENT, HUB_METHOD } from './hubEvents';
import { notifyMissedCall } from './notifications';
import i18n from '../i18n/index.js';

let pc = null;
let localStream = null;
let cameraTrack = null;
let screenStream = null;
let screenSender = null;
let pendingCandidates = [];
let ringTimer = null;
let endedTimer = null;
let connectTimer = null;
let hasTurnServer = false;

// Sau khi bấm nghe, nếu quá thời gian này mà hai máy vẫn chưa nối được tiếng/hình thì kết thúc
// và báo lý do, thay vì đứng mãi ở "Đang kết nối...".
const CONNECT_TIMEOUT_MS = 20000;

const state = () => useCallStore.getState();
const parse = (value) => (typeof value === 'string' ? JSON.parse(value) : value);
const isBusy = () => !['idle', 'ended'].includes(state().status);

function stopMedia() {
  clearTimeout(ringTimer);
  ringTimer = null;
  clearTimeout(connectTimer);
  connectTimer = null;
  screenStream?.getTracks().forEach((track) => {
    track.onended = null;
    track.stop();
  });
  screenStream = null;
  screenSender = null;
  if (pc) {
    pc.onicecandidate = null;
    pc.ontrack = null;
    pc.onconnectionstatechange = null;
    pc.close();
    pc = null;
  }
  localStream?.getTracks().forEach((track) => track.stop());
  localStream = null;
  cameraTrack = null;
  pendingCandidates = [];
}

function finish(reason = '') {
  if (reason === 'Cuộc gọi nhỡ' || reason === 'Không có phản hồi') {
    toast.warning(i18n.t('Cuộc gọi nhỡ'));
    const { peer, convId } = state();
    try {
      notifyMissedCall(peer, convId);
    } catch (error) {
      toast.error(getErrorMessage(error, i18n.t('Không thể hiện thông báo cuộc gọi nhỡ')));
    }
  }
  stopMedia();
  clearTimeout(endedTimer);
  if (!reason) {
    state().reset();
    return;
  }
  state().setEnded(reason);
  endedTimer = setTimeout(() => {
    if (state().status === 'ended') state().reset();
  }, 2500);
}

function getPeer(userId, conversationId) {
  const friend = useFriendStore.getState().friends.find((item) => sameId(item.userId, userId));
  const conversation = useChatStore
    .getState()
    .conversations.find((item) => sameId(item.id, conversationId));
  return {
    id: userId,
    name: friend?.name ?? conversation?.name ?? i18n.t('Người dùng'),
    avatarUrl: friend?.avatarUrl ?? conversation?.avatarUrl,
  };
}

function toRtcIceServers(servers) {
  if (!Array.isArray(servers))
    throw new Error(i18n.t('Máy chủ không trả về danh sách ICE server hợp lệ'));
  return servers.map((server) => ({
    urls: server.urls,
    ...(server.username ? { username: server.username } : {}),
    ...(server.credential ? { credential: server.credential } : {}),
  }));
}

async function getMedia(callType) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(i18n.t('Trình duyệt không hỗ trợ gọi (cần HTTPS hoặc localhost)'));
  }
  localStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: callType === 'video',
  });
  cameraTrack = localStream.getVideoTracks()[0] ?? null;
  state().setLocalStream(localStream);
  return localStream;
}

// Gọi khi chuyển sang "Đang kết nối...": hết giờ mà chưa nối được thì kết thúc kèm lý do rõ ràng.
// Hai máy ở hai mạng khác nhau (4G với Wi-Fi trường) thường cần máy chủ TURN để chuyển tiếp;
// chỉ có STUN thì nhiều mạng chặn kết nối trực tiếp.
function startConnectTimer() {
  clearTimeout(connectTimer);
  connectTimer = setTimeout(() => {
    if (state().status !== 'connecting') return;
    hangUp(
      hasTurnServer
        ? i18n.t('Không kết nối được âm thanh/video. Vui lòng kiểm tra mạng và thử lại.')
        : i18n.t(
            'Không kết nối được âm thanh/video: hai thiết bị ở hai mạng khác nhau cần máy chủ TURN (máy chủ hiện chưa cấu hình TURN).',
          ),
    );
  }, CONNECT_TIMEOUT_MS);
}

async function createPeer(conversationId) {
  const iceServers = toRtcIceServers(await invoke(HUB_METHOD.getIceServers, conversationId));
  hasTurnServer = iceServers.some((server) =>
    [].concat(server.urls ?? []).some((url) => /^turns?:/i.test(url)),
  );
  if (!hasTurnServer) {
    console.warn(
      '[Call] Máy chủ chỉ trả STUN, chưa có TURN: gọi giữa hai mạng khác nhau có thể không nối được.',
    );
  }
  pc = new RTCPeerConnection({ iceServers });
  pc.onicecandidate = (event) => {
    if (!event.candidate) return;
    invoke(
      HUB_METHOD.sendIceCandidate,
      conversationId,
      state().recipientId,
      event.candidate.toJSON(),
    ).catch((error) => toast.error(getErrorMessage(error, i18n.t('Gửi ICE candidate thất bại'))));
  };
  pc.ontrack = (event) => {
    state().setRemoteStream(event.streams[0] ?? new MediaStream([event.track]));
  };
  pc.onconnectionstatechange = () => {
    if (!pc) return;
    if (pc.connectionState === 'connected') {
      clearTimeout(connectTimer);
      connectTimer = null;
      state().setActive();
    } else if (pc.connectionState === 'failed') {
      hangUp(i18n.t('Mất kết nối cuộc gọi'));
    }
  };

  localStream?.getTracks().forEach((track) => pc.addTrack(track, localStream));
  return pc;
}

async function flushCandidates() {
  const candidates = pendingCandidates;
  pendingCandidates = [];
  for (const candidate of candidates) {
    await pc.addIceCandidate(candidate);
  }
}

function requiresVideo(description) {
  const sdp = description?.sdp ?? '';
  return /(?:^|\r?\n)m=video\s/m.test(sdp);
}

async function handleOffer(conversationId, fromUserId, payload) {
  if (!sameId(conversationId, state().convId)) return;
  // BE gửi offer tới mọi tab của người nhận. Tab còn đang đổ chuông nghĩa là người dùng đã
  // nghe máy ở tab/thiết bị khác: chỉ tắt chuông, KHÔNG gọi EndCall (sẽ cắt cuộc gọi kia).
  if (state().status === 'incoming') {
    finish();
    return;
  }
  if (state().status !== 'connecting' || !pc) return;
  try {
    const offer = parse(payload);
    if (requiresVideo(offer) && !localStream?.getVideoTracks().length) {
      const videoStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      videoStream.getVideoTracks().forEach((track) => {
        localStream.addTrack(track);
        pc.addTrack(track, localStream);
      });
      cameraTrack = videoStream.getVideoTracks()[0] ?? null;
      state().setLocalStream(localStream);
      state().setCallType('video');
    }
    await pc.setRemoteDescription(offer);
    await flushCandidates();
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await invoke(
      HUB_METHOD.sendSignal,
      conversationId,
      fromUserId,
      'answer',
      pc.localDescription.toJSON(),
    );
  } catch (error) {
    toast.error(getErrorMessage(error, i18n.t('Không thể xử lý lời mời WebRTC')));
    hangUp();
  }
}

function handleIncomingCall(conversationId, callerId) {
  const peer = getPeer(callerId, conversationId);
  if (isBusy()) {
    invoke(HUB_METHOD.answerCall, conversationId, callerId, false).catch((error) => {
      toast.error(getErrorMessage(error, i18n.t('Không thể từ chối cuộc gọi')));
    });
    return;
  }
  clearTimeout(endedTimer);
  state().begin({
    status: 'incoming',
    callType: 'audio',
    convId: conversationId,
    recipientId: callerId,
    peer,
  });
  ringTimer = setTimeout(() => finish('Cuộc gọi nhỡ'), RING_TIMEOUT_MS);
}

// BE chưa trả recipientId/members trong danh sách hội thoại, nên FE tự dò id người bên kia:
// 1) từ tin nhắn đã tải của người còn lại; 2) từ bạn bè trùng tên hội thoại 1-1
//    (BE đặt tên hội thoại 1-1 = tên người kia), xác nhận lại bằng POST /Conversations/direct/{id}.
async function resolveDirectRecipientId(conversation) {
  const myId = useAuthStore.getState().user?.id;
  const fromMessages = useChatStore
    .getState()
    .messages.find(
      (m) => sameId(m.conversationId, conversation.id) && m.senderId && !sameId(m.senderId, myId),
    );
  if (fromMessages) return fromMessages.senderId;

  let friends = useFriendStore.getState().friends;
  if (!friends.length) {
    await useFriendStore.getState().loadFriends();
    friends = useFriendStore.getState().friends;
  }
  const candidates = friends.filter((f) => f.name && f.name === conversation.name);
  for (const friend of candidates) {
    const direct = await chatApi.getOrCreateDirectConversation(friend.id);
    if (sameId(direct?.id, conversation.id)) return friend.id;
  }
  return null;
}

export async function startCall(conversation, callType = 'audio') {
  if (isBusy() || conversation.isGroup) return;
  let recipientId = conversation.recipientId ?? conversation.userId ?? conversation.peerUserId;
  if (!recipientId) {
    recipientId = await resolveDirectRecipientId(conversation);
    if (recipientId) {
      useChatStore.getState().updateConversationLocal(conversation.id, { recipientId });
    }
  }
  if (!recipientId) throw new Error(i18n.t('Không xác định được userId của người nhận cuộc gọi'));
  if (!isConnected()) throw new Error(i18n.t('Chưa kết nối tới máy chủ realtime'));

  clearTimeout(endedTimer);
  state().begin({
    status: 'outgoing',
    callType,
    convId: conversation.id,
    recipientId,
    peer: getPeer(recipientId, conversation.id),
  });

  try {
    await getMedia(callType);
    await createPeer(conversation.id);
    await invoke(HUB_METHOD.inviteCall, conversation.id, recipientId);
    ringTimer = setTimeout(() => finish('Không có phản hồi'), RING_TIMEOUT_MS);
  } catch (error) {
    finish(getErrorMessage(error, i18n.t('Không thể bắt đầu cuộc gọi')));
  }
}

export async function acceptCall() {
  const { status, convId, recipientId } = state();
  if (status !== 'incoming') return;
  clearTimeout(ringTimer);
  state().setStatus('connecting');
  startConnectTimer();

  try {
    await getMedia('audio');
    await createPeer(convId);
    await invoke(HUB_METHOD.answerCall, convId, recipientId, true);
  } catch (error) {
    toast.error(getErrorMessage(error, i18n.t('Không thể trả lời cuộc gọi')));
    finish();
  }
}

export function rejectCall() {
  const { status, convId, recipientId } = state();
  if (status !== 'incoming') return;
  invoke(HUB_METHOD.answerCall, convId, recipientId, false).catch((error) => {
    toast.error(getErrorMessage(error, i18n.t('Không thể từ chối cuộc gọi')));
  });
  finish();
}

export function hangUp(reason = '') {
  const { status, convId, recipientId } = state();
  if (status === 'idle' || status === 'ended') return;
  invoke(HUB_METHOD.endCall, convId, recipientId).catch((error) => {
    toast.error(getErrorMessage(error, i18n.t('Không thể kết thúc cuộc gọi trên máy chủ')));
  });
  finish(reason);
}

export function resetCall() {
  stopMedia();
  clearTimeout(endedTimer);
  state().reset();
}

export function toggleMute() {
  const muted = !state().muted;
  localStream?.getAudioTracks().forEach((track) => (track.enabled = !muted));
  state().setMuted(muted);
}

export function toggleCamera() {
  const off = !state().cameraOff;
  cameraTrack && (cameraTrack.enabled = !off);
  state().setCameraOff(off);
}

export async function toggleScreenShare() {
  if (screenStream) {
    const stream = screenStream;
    screenStream = null;
    stream.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    if (screenSender && pc) await screenSender.replaceTrack(cameraTrack ?? null);
    screenSender = null;
    state().setLocalStream(localStream);
    state().setScreenSharing(false);
    return;
  }
  if (!pc || !navigator.mediaDevices?.getDisplayMedia) {
    throw new Error(i18n.t('Chia sẻ màn hình không được trình duyệt hỗ trợ'));
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
  const track = stream.getVideoTracks()[0];
  if (!track) {
    stream.getTracks().forEach((item) => item.stop());
    throw new Error(i18n.t('Không lấy được luồng màn hình'));
  }

  const existingSender = pc.getSenders().find((sender) => sender.track?.kind === 'video');
  if (!existingSender) {
    stream.getTracks().forEach((item) => item.stop());
    throw new Error(i18n.t('Chỉ có thể chia sẻ màn hình trong cuộc gọi video'));
  }

  try {
    screenSender = existingSender;
    await screenSender.replaceTrack(track);
    screenStream = stream;
    track.onended = () => {
      toggleScreenShare().catch((error) =>
        toast.error(getErrorMessage(error, i18n.t('Không thể dừng chia sẻ màn hình'))),
      );
    };
    const previewTracks = [...(localStream?.getAudioTracks() ?? []), track];
    state().setLocalStream(new MediaStream(previewTracks));
    state().setScreenSharing(true);
    state().setCameraOff(false);
    state().setCallType('video');
  } catch (error) {
    stream.getTracks().forEach((item) => item.stop());
    screenStream = null;
    screenSender = null;
    throw error;
  }
}

export async function selectCallDevice(kind, deviceId) {
  if (!deviceId || !['audioinput', 'videoinput'].includes(kind)) return;
  if (!localStream)
    throw new Error(i18n.t('Thiết bị chỉ có thể đổi trong một cuộc gọi đang hoạt động'));
  const isVideo = kind === 'videoinput';
  if (isVideo && state().callType !== 'video') {
    throw new Error(i18n.t('Hãy bắt đầu cuộc gọi video trước khi chọn camera'));
  }
  const stream = await navigator.mediaDevices.getUserMedia(
    isVideo
      ? { video: { deviceId: { exact: deviceId } }, audio: false }
      : { audio: { deviceId: { exact: deviceId } }, video: false },
  );
  const track = isVideo ? stream.getVideoTracks()[0] : stream.getAudioTracks()[0];
  if (!track) {
    stream.getTracks().forEach((item) => item.stop());
    throw new Error(i18n.t('Không thể mở thiết bị đã chọn'));
  }

  try {
    const previousTrack = isVideo ? cameraTrack : localStream?.getAudioTracks()[0];
    const sender = pc?.getSenders().find((item) => item.track?.kind === track.kind);
    if (sender && (!isVideo || !screenStream)) await sender.replaceTrack(track);
    else if (pc && isVideo && !screenStream) pc.addTrack(track, localStream);
    if (previousTrack) {
      localStream.removeTrack(previousTrack);
      previousTrack.stop();
    }
    localStream.addTrack(track);
    if (isVideo) {
      cameraTrack = track;
      state().setCameraOff(false);
      state().setCallType('video');
    }
    state().setLocalStream(
      screenStream
        ? new MediaStream([...localStream.getAudioTracks(), ...screenStream.getVideoTracks()])
        : localStream,
    );
  } catch (error) {
    track.stop();
    throw error;
  }
}

export async function getConnectionQuality() {
  if (!pc || pc.connectionState !== 'connected') return 'unknown';
  const stats = await pc.getStats();
  let roundTripTime = 0;
  let packetLoss = 0;
  stats.forEach((report) => {
    if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.nominated) {
      roundTripTime = report.currentRoundTripTime ?? roundTripTime;
    }
    if (report.type === 'remote-inbound-rtp') {
      packetLoss = report.fractionLost ?? packetLoss;
      roundTripTime = report.roundTripTime ?? roundTripTime;
    }
  });
  if (roundTripTime > 0.4 || packetLoss > 0.1) return 'poor';
  if (roundTripTime > 0.18 || packetLoss > 0.03) return 'fair';
  return 'good';
}

export function registerCallHandlers(conn) {
  conn.on(HUB_EVENT.callIncoming, handleIncomingCall);

  conn.on(HUB_EVENT.callAnswered, async (conversationId, userId, accepted) => {
    if (
      !sameId(conversationId, state().convId) ||
      !sameId(userId, state().recipientId) ||
      state().status !== 'outgoing'
    ) {
      return;
    }
    clearTimeout(ringTimer);
    if (!accepted) {
      finish('Người nhận đã từ chối');
      return;
    }
    try {
      state().setStatus('connecting');
      startConnectTimer();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await invoke(
        HUB_METHOD.sendSignal,
        conversationId,
        userId,
        'offer',
        pc.localDescription.toJSON(),
      );
    } catch (error) {
      toast.error(getErrorMessage(error, i18n.t('Không thể tạo kết nối WebRTC')));
      hangUp();
    }
  });

  conn.on(HUB_EVENT.callBusy, (conversationId, recipientId) => {
    if (sameId(conversationId, state().convId) && sameId(recipientId, state().recipientId)) {
      finish(i18n.t('Người nhận đang bận'));
    }
  });
  conn.on(HUB_EVENT.callNoAnswer, (conversationId, recipientId) => {
    if (sameId(conversationId, state().convId) && sameId(recipientId, state().recipientId)) {
      finish('Cuộc gọi nhỡ');
    }
  });
  conn.on(HUB_EVENT.callEnded, (conversationId) => {
    if (sameId(conversationId, state().convId)) finish('Cuộc gọi đã kết thúc');
  });

  conn.on(HUB_EVENT.offer, handleOffer);
  conn.on(HUB_EVENT.answer, async (conversationId, fromUserId, payload) => {
    if (
      !sameId(conversationId, state().convId) ||
      !sameId(fromUserId, state().recipientId) ||
      !pc
    ) {
      return;
    }
    try {
      await pc.setRemoteDescription(parse(payload));
      await flushCandidates();
    } catch (error) {
      toast.error(getErrorMessage(error, i18n.t('Không thể xử lý phản hồi cuộc gọi')));
      hangUp();
    }
  });
  conn.on(HUB_EVENT.iceCandidate, async (conversationId, fromUserId, candidate) => {
    if (!sameId(conversationId, state().convId) || !sameId(fromUserId, state().recipientId)) {
      return;
    }
    try {
      const parsed = parse(candidate);
      if (!pc || !pc.remoteDescription) {
        pendingCandidates.push(parsed);
        return;
      }
      await pc.addIceCandidate(parsed);
    } catch (error) {
      toast.error(getErrorMessage(error, i18n.t('Không thể thêm ICE candidate')));
    }
  });
}
