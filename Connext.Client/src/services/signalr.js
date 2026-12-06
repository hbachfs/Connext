import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import {
  mapConversation,
  mapMessage,
  mapPoll,
  REACTION_TO_EMOJI,
  toApiMessageType,
} from '../api/mappers';
import * as chatApi from '../api/chatApi';
import { useAuthStore } from '../store/authStore';
import { useChatStore } from '../store/chatStore';
import { useFriendStore } from '../store/friendStore';
import { toast, useUiStore } from '../store/uiStore';
import { getErrorMessage } from '../utils/error';
import { sameId } from '../utils/format';
import { getConnection, invoke, isConnected, setConnection } from './hub';
import { HUB_EVENT, HUB_METHOD } from './hubEvents';
import { API_BASE_URL } from '../config';
import { registerCallHandlers } from './callService';
import { notifyBackgroundMessage } from './notifications';
import i18n from '../i18n/index.js';

let warnedMissingConversationId = false;
let connectionStartPromise = null;
const pendingConversationJoins = new Map();
const joinedConversationIds = new Set();
let readTimer = null;
let queuedReadConversationId = null;

function getHubUrl() {
  // API_BASE_URL = '/api' trên server → hub là '/hubs/chat' cùng tên miền
  const origin = API_BASE_URL.replace(/\/+$/, '').replace(/\/api$/i, '');
  return `${origin}/hubs/chat`;
}

function warnMissingConversationId() {
  if (warnedMissingConversationId || !import.meta.env.DEV) return;
  warnedMissingConversationId = true;
  console.warn(
    '[SignalR] Message DTO thiếu conversationId; không thể định tuyến event an toàn. TODO(HUB).',
  );
}

function routeMessage(raw) {
  let message;
  try {
    message = mapMessage(raw);
  } catch (error) {
    toast.error(getErrorMessage(error, i18n.t('Tin nhắn từ máy chủ không hợp lệ')));
    return;
  }

  const conversationId = message.conversationId;
  if (conversationId == null) {
    warnMissingConversationId();
    return;
  }

  const isCurrentConversation = sameId(useChatStore.getState().currentConvId, conversationId);
  useChatStore.getState().receiveMessage(conversationId, message);
  if (!message.mine) {
    const conversation = useChatStore
      .getState()
      .conversations.find((item) => sameId(item.id, conversationId));
    try {
      notifyBackgroundMessage(message, conversation);
    } catch (error) {
      toast.error(getErrorMessage(error, i18n.t('Không thể hiện thông báo tin nhắn')));
    }
  }
  if (
    isCurrentConversation &&
    !message.mine &&
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible'
  ) {
    queuedReadConversationId = conversationId;
    clearTimeout(readTimer);
    readTimer = setTimeout(() => {
      const readId = queuedReadConversationId;
      queuedReadConversationId = null;
      if (readId == null) return;
      chatApi.markConversationRead(readId).catch((error) => {
        toast.error(getErrorMessage(error, i18n.t('Không thể đánh dấu hội thoại đã đọc')));
      });
    }, 300);
  }
  if (!message.mine) {
    invoke(HUB_METHOD.acknowledgeDelivered, message.id).catch((error) => {
      toast.error(getErrorMessage(error, i18n.t('Không thể xác nhận đã nhận tin nhắn')));
    });
  }
}

function registerHandlers(conn) {
  const chat = () => useChatStore.getState();
  const friends = () => useFriendStore.getState();

  conn.on(HUB_EVENT.receiveMessage, routeMessage);
  conn.on(HUB_EVENT.messageMentioned, routeMessage);

  conn.on(HUB_EVENT.typing, (userId, conversationId, isTyping) => {
    const user = friends().friends.find((friend) => sameId(friend.userId, userId));
    chat().setTyping(conversationId, { id: userId, name: user?.name ?? i18n.t('Ai đó') }, isTyping);
  });

  conn.on(HUB_EVENT.messageDelivered, (messageId, userId) => {
    chat().applyMessageDelivery(messageId, userId);
  });

  conn.on(HUB_EVENT.messageRecalled, (messageId) => {
    chat().removeMessageById(messageId);
  });

  // BE gửi tin đã sửa (cả nội dung mới và editedAt) cho mọi người trong hội thoại
  conn.on(HUB_EVENT.messageEdited, (raw) => {
    if (!raw?.conversationId || !raw?.id) return;
    chat().editMessageLocal(raw.conversationId, raw.id, raw.content ?? '', raw.editedAt);
  });

  // BE gửi { conversationId, readerId, readAt } khi người khác đánh dấu đã đọc
  conn.on(HUB_EVENT.messagesRead, (payload) => {
    if (!payload?.conversationId) return;
    chat().markConversationSeen(payload.conversationId, payload.readerId);
  });

  conn.on(HUB_EVENT.onlineChanged, (userId, isOnline) => {
    friends().setOnline(userId, isOnline);
    chat().setMemberOnline(userId, isOnline);
  });

  conn.on(HUB_EVENT.reactionAdded, (messageId, userId, reactionName) => {
    const emoji = REACTION_TO_EMOJI[reactionName];
    if (emoji) chat().applyReactionEvent(messageId, userId, emoji, true);
  });
  conn.on(HUB_EVENT.reactionRemoved, (messageId, userId, reactionName) => {
    const emoji = REACTION_TO_EMOJI[reactionName];
    if (emoji) chat().applyReactionEvent(messageId, userId, emoji, false);
  });

  conn.on(HUB_EVENT.messagePinned, (conversationId, messageId) => {
    if (sameId(conversationId, chat().currentConvId)) chat().loadPinnedMessages(conversationId);
    const message = chat().messages.find((item) => sameId(item.id, messageId));
    if (message) chat().pinMessageLocal(message);
  });
  conn.on(HUB_EVENT.messageUnpinned, (conversationId, messageId) => {
    if (sameId(conversationId, chat().currentConvId)) {
      chat().unpinMessageLocal(messageId);
      chat().loadPinnedMessages(conversationId);
    }
  });

  conn.on(HUB_EVENT.pollCreated, routeMessage);
  conn.on(HUB_EVENT.pollVoted, (update) => {
    try {
      const poll = mapPoll(update?.poll ?? update);
      if (poll) chat().applyPollUpdate(poll);
    } catch (error) {
      toast.error(getErrorMessage(error, i18n.t('Kết quả bình chọn từ máy chủ không hợp lệ')));
    }
  });

  conn.on(HUB_EVENT.conversationCreated, (conversation) => {
    const mapped = mapConversation(conversation);
    if (mapped?.id == null) return;
    // Sự kiện gửi kèm tên hội thoại 1-1 theo góc nhìn người tạo (tên của chính mình),
    // nên với hội thoại 1-1 tải lại danh sách từ API để có đúng tên người bên kia
    if (!mapped.isGroup) chat().loadConversations();
    else chat().addConversationLocal(mapped);
  });
  conn.on(HUB_EVENT.conversationMemberAdded, (conversationId, userId) => {
    chat().addConvMemberLocal(conversationId, userId);
  });
  conn.on(HUB_EVENT.conversationMemberRemoved, (conversationId, removedUserIds) => {
    chat().removeConvMembersLocal(conversationId, removedUserIds ?? []);
    const currentUserId = useAuthStore.getState().user?.id;
    if ((removedUserIds ?? []).some((id) => sameId(id, currentUserId))) {
      chat().removeConversation(conversationId);
      if (sameId(chat().currentConvId, conversationId)) chat().closeConversation();
    }
  });
  conn.on(HUB_EVENT.conversationRemoved, (conversationId) => {
    chat().removeConversation(conversationId);
    if (sameId(chat().currentConvId, conversationId)) chat().closeConversation();
  });
  conn.on(HUB_EVENT.conversationRenamed, (conversationId, name) => {
    chat().renameConversationLocal(conversationId, name);
  });
  conn.on(HUB_EVENT.conversationMemberRoleChanged, (conversationId, memberId, role) => {
    chat().updateMemberRoleLocal(conversationId, memberId, role);
  });
  conn.on(HUB_EVENT.groupAvatarUpdated, (conversationId, avatarUrl) => {
    chat().updateConversationAvatarLocal(conversationId, avatarUrl);
  });

  registerCallHandlers(conn);

  conn.onreconnected(async () => {
    useUiStore.getState().setConnectionStatus('connected');
    const currentConversationId = chat().currentConvId;
    joinedConversationIds.clear();
    if (currentConversationId != null) {
      pendingConversationJoins.set(String(currentConversationId), currentConversationId);
      await flushConversationJoins(conn);
    }
    await chat().loadConversations();
    if (currentConversationId) {
      await chat().loadPinnedMessages(currentConversationId);
      await chat().reloadCurrentMessages(currentConversationId);
    }
  });
  conn.onreconnecting(() => {
    useUiStore
      .getState()
      .setConnectionStatus(
        typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'reconnecting',
      );
  });
  conn.onclose(() => {
    useUiStore
      .getState()
      .setConnectionStatus(
        typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'disconnected',
      );
  });
}

async function flushConversationJoins(conn) {
  for (const [key, conversationId] of pendingConversationJoins) {
    try {
      await conn.invoke(HUB_METHOD.joinConversation, conversationId);
      joinedConversationIds.add(key);
      pendingConversationJoins.delete(key);
    } catch (error) {
      toast.error(getErrorMessage(error, i18n.t('Không thể tham gia kênh realtime của hội thoại')));
    }
  }
}

export async function startConnection() {
  const token = useAuthStore.getState().token;
  if (!token) return false;

  const existing = getConnection();
  if (existing?.state === HubConnectionState.Connected) {
    useUiStore.getState().setConnectionStatus('connected');
    return true;
  }
  if (existing?.state === HubConnectionState.Connecting && connectionStartPromise) {
    return connectionStartPromise;
  }
  if (
    existing &&
    [HubConnectionState.Reconnecting, HubConnectionState.Disconnecting].includes(existing.state)
  ) {
    return true;
  }

  const conn = new HubConnectionBuilder()
    .withUrl(getHubUrl(), { accessTokenFactory: () => useAuthStore.getState().token ?? '' })
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Warning)
    .build();

  setConnection(conn);
  registerHandlers(conn);
  useUiStore.getState().setConnectionStatus('reconnecting');

  const startPromise = (async () => {
    try {
      await conn.start();
      useUiStore.getState().setConnectionStatus('connected');
      await flushConversationJoins(conn);
      return true;
    } catch (error) {
      if (getConnection() !== conn) return false;
      setConnection(null);
      useUiStore
        .getState()
        .setConnectionStatus(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'disconnected',
        );
      toast.error(getErrorMessage(error, i18n.t('Không thể kết nối tới máy chủ realtime')));
      return false;
    }
  })();
  connectionStartPromise = startPromise;
  try {
    return await startPromise;
  } finally {
    if (connectionStartPromise === startPromise) connectionStartPromise = null;
  }
}

export async function joinConversation(conversationId) {
  if (conversationId == null) return;
  const key = String(conversationId);
  if (joinedConversationIds.has(key)) return;
  pendingConversationJoins.set(key, conversationId);
  if (!isConnected()) {
    const started = await startConnection();
    if (!started || !isConnected()) return;
  }
  await flushConversationJoins(getConnection());
}

export async function stopConnection() {
  const conn = getConnection();
  setConnection(null);
  pendingConversationJoins.clear();
  joinedConversationIds.clear();
  connectionStartPromise = null;
  clearTimeout(readTimer);
  readTimer = null;
  queuedReadConversationId = null;
  useUiStore.getState().setConnectionStatus('disconnected');
  if (conn) await conn.stop();
}

export async function sendMessage(conversationId, message) {
  try {
    await invoke(HUB_METHOD.sendMessage, {
      conversationId,
      content: message.content,
      type: toApiMessageType(message.type),
      replyToMessageId: message.replyTo?.id ?? message.replyToMessageId ?? null,
      mentionedUserIds: message.mentionedUserIds ?? [],
    });
    return true;
  } catch (error) {
    useChatStore
      .getState()
      .markMessageFailed(message.id, getErrorMessage(error, i18n.t('Gửi tin nhắn thất bại')));
    return false;
  }
}

export async function sendTyping(conversationId, isTyping = true) {
  if (!isConnected()) return;
  try {
    await invoke(HUB_METHOD.typing, conversationId, isTyping);
  } catch {
    // Typing là tín hiệu tạm thời; lỗi kết nối đã được thể hiện ở trạng thái Hub.
  }
}

export async function emitRecallMessage(conversationId, messageId) {
  await invoke(HUB_METHOD.recallMessage, conversationId, messageId);
}

export async function emitReaction(conversationId, messageId, emoji, add) {
  const reactionName = Object.entries(REACTION_TO_EMOJI).find(([, value]) => value === emoji)?.[0];
  if (!reactionName) throw new Error(i18n.t('Biểu tượng cảm xúc này chưa được hỗ trợ'));
  await invoke(
    add ? HUB_METHOD.addReaction : HUB_METHOD.removeReaction,
    conversationId,
    messageId,
    reactionName,
  );
}

// TODO(HUB): Chưa có method chỉnh sửa tin nhắn; input đề xuất (conversationId, messageId, content).
export async function emitEditMessage(conversationId, messageId, content) {
  void conversationId;
  void messageId;
  void content;
  // await invoke('EditMessage', conversationId, messageId, content);
  throw new Error(i18n.t('Backend chưa có method chỉnh sửa tin nhắn'));
}
