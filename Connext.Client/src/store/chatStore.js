import { create } from 'zustand';
import * as chatApi from '../api/chatApi';
import { useAuthStore } from './authStore';
import { useFriendStore } from './friendStore';
import { getErrorMessage } from '../utils/error';
import { currentTime, formatLastSeen, sameId, toDate } from '../utils/format';
import { toast } from './uiStore';
import { applyConvPrefs, isBeforeDeletion, setConvFlag } from './convPrefs';
import i18n from '../i18n/index.js';

export const PAGE_SIZE = 20;

// Dùng để bỏ qua kết quả tải tin nhắn của cuộc trò chuyện cũ khi người dùng đã chuyển sang cuộc khác
let loadToken = 0;

const lastOf = (m) => ({
  content: m.recalled ? i18n.t('Tin nhắn đã được thu hồi') : m.content,
  time: m.time || currentTime(),
});
const HIDDEN_MESSAGES_KEY = 'connext-hidden-messages';

function readHiddenMessages() {
  try {
    return JSON.parse(localStorage.getItem(HIDDEN_MESSAGES_KEY) || '{}');
  } catch {
    return {};
  }
}

// Sắp xếp hội thoại: ghim lên đầu, sau đó mới nhất theo tin nhắn cuối
function sortConversations(list) {
  return [...list].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    const tA = toDate(a.lastMessage?.time || 0).getTime() || 0;
    const tB = toDate(b.lastMessage?.time || 0).getTime() || 0;
    return tB - tA;
  });
}

// Đưa hội thoại vừa có tin mới lên đầu (sau các hội thoại đang ghim nếu nó chưa ghim)
function promoteConversation(conversations, convId, updater) {
  const updated = conversations.map((c) => (sameId(c.id, convId) ? updater(c) : c));
  const target = updated.find((c) => sameId(c.id, convId));
  if (!target) return updated;
  const others = updated.filter((c) => !sameId(c.id, convId));
  if (target.pinned) return [target, ...others];
  const firstUnpinnedIdx = others.findIndex((c) => !c.pinned);
  if (firstUnpinnedIdx === -1) return [...others, target];
  return [...others.slice(0, firstUnpinnedIdx), target, ...others.slice(firstUnpinnedIdx)];
}

export const selectTotalUnread = (s) =>
  s.conversations.reduce((total, c) => total + (c.unread || 0), 0);

export const useChatStore = create((set, get) => ({
  // ----- danh sách hội thoại -----
  conversations: [],
  conversationsLoading: false,
  conversationsError: null,
  filter: 'all', // 'all' | 'unread' | 'read'
  keepVisibleId: null,

  // ----- hội thoại đang mở -----
  currentConvId: null,
  messages: [],
  hiddenMessagesByConv: readHiddenMessages(),
  pinnedMessages: [],
  oldestId: null,
  hasMore: true,
  isLoading: false,
  messagesError: null,
  loadStatus: null, // null | 'loading' | 'end'
  messageStatus: null, // null | 'sent' | 'delivered' | 'seen'

  // ----- tương tác soạn tin & realtime -----
  replyTo: null, // message object đang trả lời
  editingMessage: null, // message object đang sửa
  typingByConv: {}, // { [convId]: Array<{ id, name, expiresAt }> }
  unreadWhileScrolled: 0, // số tin mới nhận khi đang cuộn lên xem tin cũ

  // ----- thành viên nhóm của hội thoại hiện tại -----
  currentConvMembers: [], // Array<{ id, name, avatarUrl?, role: 'Admin'|'Member', online? }>
  currentConvMembersLoading: false,
  currentConvMembersError: null,

  // ===== Hội thoại =====
  loadConversations: async () => {
    set({ conversationsLoading: true, conversationsError: null });
    try {
      const list = (await chatApi.getConversations()) ?? [];
      get().setConversations(list);
      set({ conversationsLoading: false, conversationsError: null });
    } catch (err) {
      set({
        conversationsLoading: false,
        conversationsError: getErrorMessage(err, i18n.t('Không tải được danh sách hội thoại')),
      });
    }
  },

  setConversations: (list) =>
    set((s) => ({
      conversations: sortConversations(
        // Gắn ghim / tắt thông báo / lưu trữ / chưa đọc / đã xóa đã lưu trên trình duyệt
        applyConvPrefs(list).map((c) => (sameId(c.id, s.currentConvId) ? { ...c, unread: 0 } : c)),
      ),
    })),

  // Cập nhật một field của hội thoại trong danh sách (vd: tên, avatar, archived...)
  updateConversationLocal: (convId, patch) =>
    set((s) => ({
      conversations: s.conversations.map((c) => (sameId(c.id, convId) ? { ...c, ...patch } : c)),
    })),

  setFilter: (filter) => set({ filter, keepVisibleId: null }),

  openConversation: (id) => {
    loadToken++;
    set((s) => ({
      currentConvId: id,
      messages: [],
      pinnedMessages: [],
      oldestId: null,
      hasMore: true,
      isLoading: false,
      messagesError: null,
      loadStatus: null,
      messageStatus: null,
      replyTo: null,
      editingMessage: null,
      unreadWhileScrolled: 0,
      currentConvMembers: [],
      currentConvMembersLoading: false,
      currentConvMembersError: null,
      keepVisibleId: s.filter === 'unread' ? id : s.keepVisibleId,
      conversations: s.conversations.map((c) => (sameId(c.id, id) ? { ...c, unread: 0 } : c)),
    }));
    // Mở hội thoại thì bỏ dấu "chưa đọc" người dùng tự đặt
    setConvFlag('unread', id, false);
    get().loadPinnedMessages(id);
    // Tải ngay trang tin mới nhất. Danh sách (Virtuoso) chỉ hiện khi đã có tin,
    // nên không thể chờ sự kiện "cuộn lên đầu" để tải trang đầu tiên.
    get().loadOlder();
  },

  closeConversation: () => {
    loadToken++;
    set({
      currentConvId: null,
      messages: [],
      pinnedMessages: [],
      oldestId: null,
      hasMore: true,
      isLoading: false,
      messagesError: null,
      loadStatus: null,
      messageStatus: null,
      replyTo: null,
      editingMessage: null,
      unreadWhileScrolled: 0,
      currentConvMembers: [],
      currentConvMembersLoading: false,
      currentConvMembersError: null,
    });
  },

  // ===== Tin nhắn ghim =====
  loadPinnedMessages: async (convId) => {
    try {
      const pins = await chatApi.getPinnedMessages(convId);
      if (sameId(get().currentConvId, convId)) {
        set({ pinnedMessages: pins ?? [] });
      }
    } catch (error) {
      toast.error(getErrorMessage(error, i18n.t('Không thể tải tin nhắn đã ghim')));
    }
  },

  pinMessageLocal: (msg) =>
    set((s) => ({
      pinnedMessages: s.pinnedMessages.some((p) => sameId(p.id, msg.id))
        ? s.pinnedMessages
        : [msg, ...s.pinnedMessages],
      messages: s.messages.map((m) => (sameId(m.id, msg.id) ? { ...m, pinned: true } : m)),
    })),

  unpinMessageLocal: (messageId) =>
    set((s) => ({
      pinnedMessages: s.pinnedMessages.filter((p) => !sameId(p.id, messageId)),
      messages: s.messages.map((m) => (sameId(m.id, messageId) ? { ...m, pinned: false } : m)),
    })),

  // ===== Phân trang tin nhắn =====
  loadOlder: async () => {
    const { currentConvId, isLoading, hasMore, oldestId } = get();
    if (currentConvId == null || isLoading || !hasMore) return;

    const token = loadToken;
    const wasFirstLoad = oldestId === null;
    set({ isLoading: true, messagesError: null, loadStatus: wasFirstLoad ? null : 'loading' });

    let page;
    try {
      // Lần đầu chưa có mốc; các lần sau lấy những tin cũ hơn tin cũ nhất đang có
      page = await chatApi.getMessages(currentConvId, PAGE_SIZE, wasFirstLoad ? null : oldestId);
    } catch (err) {
      if (token === loadToken) {
        set({
          isLoading: false,
          hasMore: false,
          loadStatus: null,
          messagesError: getErrorMessage(err, i18n.t('Không tải được tin nhắn')),
        });
      }
      return;
    }
    if (token !== loadToken) return;
    // Hội thoại đã "xóa phía mình": không hiện lại các tin có từ trước lúc xóa
    const list = (page?.items ?? []).filter((m) => !isBeforeDeletion(currentConvId, m.time));

    set((s) => {
      const existingIds = new Set(s.messages.map((m) => String(m.id)));
      const hiddenIds = s.hiddenMessagesByConv[String(currentConvId)] ?? [];
      const deduped = list.filter(
        (m) => !existingIds.has(String(m.id)) && !hiddenIds.some((id) => sameId(id, m.id)),
      );
      const messages = [...deduped, ...s.messages];
      let messageStatus = s.messageStatus;
      if (wasFirstLoad) {
        const last = messages[messages.length - 1];
        // Chỉ hiện trạng thái khi tin cuối là tin chữ/ảnh của mình, không gắn dưới dòng cuộc gọi
        messageStatus = last?.mine && last.type !== 'system' ? (last.status ?? 'seen') : null;
      }
      return {
        messages,
        oldestId: page?.nextCursor ?? s.oldestId,
        hasMore: page?.hasMore === true,
        isLoading: false,
        messagesError: null,
        loadStatus: null,
        messageStatus,
      };
    });
  },

  retryLoadMessages: () => {
    set({ hasMore: true, messagesError: null });
    get().loadOlder();
  },

  reloadCurrentMessages: async (convId) => {
    if (!sameId(get().currentConvId, convId)) return;
    const token = ++loadToken;
    set({ isLoading: true, messagesError: null });
    try {
      const page = await chatApi.getMessages(convId, PAGE_SIZE);
      if (token !== loadToken || !sameId(get().currentConvId, convId)) return;
      set((s) => {
        const hiddenIds = s.hiddenMessagesByConv[String(convId)] ?? [];
        const visibleLoaded = page.items
          .filter((message) => !isBeforeDeletion(convId, message.time))
          .filter((message) => !hiddenIds.some((id) => sameId(id, message.id)));
        const serverIds = new Set(visibleLoaded.map((message) => String(message.id)));
        const pending = s.messages.filter(
          (message) =>
            ['sending', 'failed'].includes(message.status) && !serverIds.has(String(message.id)),
        );
        return {
          messages: [...visibleLoaded, ...pending],
          oldestId: page.nextCursor,
          hasMore: page.hasMore,
          isLoading: false,
          messagesError: null,
        };
      });
    } catch (error) {
      if (token === loadToken) {
        set({
          isLoading: false,
          messagesError: getErrorMessage(error, i18n.t('Không thể đồng bộ tin nhắn')),
        });
      }
    }
  },

  // ===== Soạn / Sửa / Reply =====
  setReplyTo: (message) => set({ replyTo: message, editingMessage: null }),
  clearReplyTo: () => set({ replyTo: null }),
  setEditingMessage: (message) => set({ editingMessage: message, replyTo: null }),
  clearEditingMessage: () => set({ editingMessage: null }),
  resetUnreadWhileScrolled: () => set({ unreadWhileScrolled: 0 }),
  incrementUnreadWhileScrolled: () =>
    set((s) => ({ unreadWhileScrolled: s.unreadWhileScrolled + 1 })),

  // Thêm tin nhắn của mình vào khung chat ngay lập tức với trạng thái 'sending'
  addMyMessage: (partial) => {
    const { currentConvId, replyTo } = get();
    if (currentConvId == null) return null;

    const msg = {
      type: 'text',
      reactions: [],
      ...partial,
      id: partial.id || `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      conversationId: currentConvId,
      mine: true,
      time: currentTime(),
      status: partial.status || 'sending',
      isNew: true,
      replyTo:
        partial.replyTo ??
        (replyTo
          ? {
              id: replyTo.id,
              senderName: replyTo.mine ? i18n.t('Bạn') : replyTo.senderName || i18n.t('Người gửi'),
              content: replyTo.content,
              type: replyTo.type,
            }
          : null),
    };
    set((s) => ({
      messages: [...s.messages, msg],
      replyTo: null,
      messageStatus: msg.status,
      conversations: promoteConversation(s.conversations, currentConvId, (c) => ({
        ...c,
        lastMessage: lastOf(msg),
      })),
    }));
    return msg;
  },

  updateMessageUploadProgress: (tempId, progress) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        sameId(m.id, tempId) ? { ...m, uploadProgress: progress } : m,
      ),
    })),

  markMessageSent: (tempId) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        sameId(m.id, tempId)
          ? { ...m, status: 'sent', uploadProgress: undefined, sendError: undefined }
          : m,
      ),
      messageStatus: 'sent',
    })),

  markMessageSending: (messageId) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        sameId(m.id, messageId) ? { ...m, status: 'sending', sendError: undefined } : m,
      ),
    })),

  markMessageFailed: (tempId, errorMsg) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        sameId(m.id, tempId)
          ? { ...m, status: 'failed', sendError: errorMsg, uploadProgress: undefined }
          : m,
      ),
    })),

  replaceMessage: (tempId, saved) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        sameId(m.id, tempId)
          ? {
              ...m,
              ...saved,
              status: saved?.status || 'sent',
              sendError: undefined,
              uploadProgress: undefined,
            }
          : m,
      ),
      messageStatus: saved?.status || 'sent',
    })),

  setMessageStatus: (status) => set({ messageStatus: status }),

  // Sửa / Thu hồi / Xóa phía mình / Reaction
  editMessageLocal: (convId, messageId, content, editedAt = currentTime()) =>
    set((s) => ({
      messages: sameId(convId, s.currentConvId)
        ? s.messages.map((m) =>
            sameId(m.id, messageId) ? { ...m, content, edited: true, editedAt } : m,
          )
        : s.messages,
    })),

  recallMessageLocal: (convId, messageId) =>
    set((s) => ({
      messages: sameId(convId, s.currentConvId)
        ? s.messages.map((m) =>
            sameId(m.id, messageId)
              ? { ...m, recalled: true, content: i18n.t('Tin nhắn đã được thu hồi'), reactions: [] }
              : m,
          )
        : s.messages,
      pinnedMessages: sameId(convId, s.currentConvId)
        ? s.pinnedMessages.filter((p) => !sameId(p.id, messageId))
        : s.pinnedMessages,
    })),

  deleteMessageLocal: (convId, messageId) => {
    const current = get().hiddenMessagesByConv;
    const key = String(convId);
    const hiddenIds = current[key] ?? [];
    const next = hiddenIds.some((id) => sameId(id, messageId))
      ? current
      : { ...current, [key]: [...hiddenIds, messageId] };
    let persisted = true;
    try {
      localStorage.setItem(HIDDEN_MESSAGES_KEY, JSON.stringify(next));
    } catch {
      persisted = false;
    }
    set((s) => ({
      hiddenMessagesByConv: next,
      messages: sameId(convId, s.currentConvId)
        ? s.messages.filter((m) => !sameId(m.id, messageId))
        : s.messages,
      pinnedMessages: sameId(convId, s.currentConvId)
        ? s.pinnedMessages.filter((p) => !sameId(p.id, messageId))
        : s.pinnedMessages,
    }));
    return persisted;
  },

  toggleReactionLocal: (convId, messageId, emoji) =>
    set((s) => {
      if (!sameId(convId, s.currentConvId)) return s;
      return {
        messages: s.messages.map((m) => {
          if (!sameId(m.id, messageId)) return m;
          const cur = Array.isArray(m.reactions) ? [...m.reactions] : [];
          const idx = cur.findIndex((r) => r.emoji === emoji);
          if (idx === -1) {
            cur.push({ emoji, count: 1, mine: true });
          } else if (cur[idx].mine) {
            if (cur[idx].count <= 1) cur.splice(idx, 1);
            else cur[idx] = { ...cur[idx], count: cur[idx].count - 1, mine: false };
          } else {
            cur[idx] = { ...cur[idx], count: cur[idx].count + 1, mine: true };
          }
          return { ...m, reactions: cur };
        }),
      };
    }),

  setMessageReactions: (convId, messageId, reactions) =>
    set((s) => ({
      messages: sameId(convId, s.currentConvId)
        ? s.messages.map((m) => (sameId(m.id, messageId) ? { ...m, reactions } : m))
        : s.messages,
    })),

  // Cập nhật poll sau khi bỏ phiếu
  updatePollLocal: (messageId, poll) =>
    set((s) => ({
      messages: s.messages.map((m) => (sameId(m.id, messageId) ? { ...m, poll } : m)),
    })),

  // Đang nhập (... đang nhập)
  setTyping: (convId, user, isTyping) =>
    set((s) => {
      const key = String(convId);
      const now = Date.now();
      const active = (s.typingByConv[key] || []).filter((u) => u.expiresAt > now);
      const userId = user?.id ?? user?.userId ?? user?.name ?? 'peer';
      const filtered = active.filter((u) => !sameId(u.id, userId));
      const next = isTyping
        ? [...filtered, { id: userId, name: user?.name || i18n.t('Ai đó'), expiresAt: now + 4500 }]
        : filtered;
      return { typingByConv: { ...s.typingByConv, [key]: next } };
    }),

  // Chỉ gọi khi message có conversationId xác định từ backend hoặc REST.
  receiveMessage: (convId, message) => {
    if (convId == null || !message?.id) return;
    if (!get().conversations.some((c) => sameId(c.id, convId))) {
      get().loadConversations();
      return;
    }
    const m = {
      type: 'text',
      mine: false,
      time: currentTime(),
      reactions: [],
      isNew: true,
      ...message,
    };
    set((s) => {
      const isCurrent = sameId(convId, s.currentConvId);
      if (isCurrent && s.messages.some((x) => sameId(x.id, m.id))) return s;
      const pendingIndex =
        isCurrent && m.mine
          ? s.messages.findIndex(
              (x) =>
                x.mine &&
                x.status === 'sending' &&
                x.content === m.content &&
                x.type === m.type &&
                ((x.replyTo?.id ?? null) === (m.replyToMessageId ?? m.replyTo?.id ?? null) ||
                  sameId(x.replyTo?.id, m.replyToMessageId ?? m.replyTo?.id)),
            )
          : -1;
      const messages = isCurrent
        ? pendingIndex >= 0
          ? s.messages.map((x, index) => (index === pendingIndex ? { ...x, ...m, isNew: true } : x))
          : [...s.messages, m]
        : s.messages;
      // Xóa trạng thái typing của người vừa gửi
      const key = String(convId);
      const nextTyping = (s.typingByConv[key] || []).filter((u) => !sameId(u.id, m.senderId));
      return {
        messages,
        // Tin của chính mình cũng quay về qua ReceiveMessage: giữ trạng thái "Đã gửi/Đã nhận"
        messageStatus: isCurrent ? (m.mine ? (m.status ?? 'sent') : null) : s.messageStatus,
        typingByConv: { ...s.typingByConv, [key]: nextTyping },
        conversations: promoteConversation(s.conversations, convId, (c) => ({
          ...c,
          unread: isCurrent ? c.unread : (c.unread || 0) + 1,
          lastMessage: lastOf(m),
        })),
      };
    });
  },

  addConversationLocal: (conversation) =>
    set((s) => {
      const existing = s.conversations.find((item) => sameId(item.id, conversation.id));
      const list = existing
        ? s.conversations.map((item) =>
            sameId(item.id, conversation.id) ? { ...item, ...conversation } : item,
          )
        : [conversation, ...s.conversations];
      return { conversations: sortConversations(list) };
    }),

  renameConversationLocal: (convId, name) =>
    set((s) => ({
      conversations: s.conversations.map((c) => (sameId(c.id, convId) ? { ...c, name } : c)),
    })),

  updateConversationAvatarLocal: (convId, avatarUrl) =>
    set((s) => ({
      conversations: s.conversations.map((c) => (sameId(c.id, convId) ? { ...c, avatarUrl } : c)),
    })),

  removeMessageById: (messageId) => {
    const convId = get().currentConvId;
    if (convId != null) get().recallMessageLocal(convId, messageId);
  },

  // Sự kiện MessagesRead: người kia đã đọc hội thoại → mọi tin của mình chuyển "Đã xem"
  markConversationSeen: (convId, readerId) =>
    set((s) => {
      if (!sameId(s.currentConvId, convId)) return {};
      return {
        messages: s.messages.map((m) =>
          m.mine && m.type !== 'system'
            ? { ...m, status: 'seen', readByUserIds: [...(m.readByUserIds ?? []), readerId] }
            : m,
        ),
        messageStatus: s.messageStatus ? 'seen' : s.messageStatus,
      };
    }),

  applyMessageDelivery: (messageId, userId) =>
    set((s) => ({
      messages: s.messages.map((m) => {
        if (!sameId(m.id, messageId)) return m;
        const ids = m.deliveredToUserIds ?? [];
        const deliveredToUserIds = ids.some((id) => sameId(id, userId)) ? ids : [...ids, userId];
        return {
          ...m,
          deliveredToUserIds,
          status: deliveredToUserIds.length ? 'delivered' : 'sent',
        };
      }),
    })),

  setMemberOnline: (userId, online) =>
    set((s) => ({
      currentConvMembers: s.currentConvMembers.map((member) =>
        sameId(member.id, userId) ? { ...member, online } : member,
      ),
      conversations: s.conversations.map((conversation) =>
        Array.isArray(conversation.members) &&
        conversation.members.some((member) => sameId(member.id, userId))
          ? {
              ...conversation,
              members: conversation.members.map((member) =>
                sameId(member.id, userId) ? { ...member, online } : member,
              ),
            }
          : conversation,
      ),
    })),

  applyReactionEvent: (messageId, userId, emoji, added) =>
    set((s) => ({
      messages: s.messages.map((m) => {
        if (!sameId(m.id, messageId)) return m;
        const reactions = [...(m.reactions ?? [])];
        const index = reactions.findIndex((r) => r.emoji === emoji);
        const current =
          index >= 0 ? reactions[index] : { emoji, name: null, userIds: [], count: 0, mine: false };
        const userIds = current.userIds ?? [];
        const alreadyAdded = userIds.some((id) => sameId(id, userId));
        if (added && alreadyAdded) return m;
        if (!added && !alreadyAdded) return m;
        const nextUserIds = added
          ? [...userIds, userId]
          : userIds.filter((id) => !sameId(id, userId));
        const currentUserId = useAuthStore.getState().user?.id;
        const nextReaction = {
          ...current,
          userIds: nextUserIds,
          count: nextUserIds.length,
          mine: nextUserIds.some((id) => sameId(id, currentUserId)),
        };
        if (nextUserIds.length === 0) reactions.splice(index, 1);
        else if (index >= 0) reactions[index] = nextReaction;
        else reactions.push(nextReaction);
        return { ...m, reactions };
      }),
    })),

  applyPollUpdate: (poll) =>
    set((s) => ({
      messages: s.messages.map((m) =>
        sameId(m.id, poll.messageId) ? { ...m, poll, conversationId: poll.conversationId } : m,
      ),
    })),

  setOnline: (convId, online, lastSeen) =>
    set((s) => ({
      conversations: s.conversations.map((c) =>
        sameId(c.id, convId)
          ? { ...c, online, status: online ? i18n.t('Đang hoạt động') : formatLastSeen(lastSeen) }
          : c,
      ),
    })),

  addConvMemberLocal: (convId, userId, memberData = {}) => {
    if (!sameId(convId, get().currentConvId)) return;
    const friend = useFriendStore
      .getState()
      .friends.find((item) => sameId(item.userId, userId) || sameId(item.id, userId));
    set((s) => ({
      currentConvMembers: s.currentConvMembers.some((member) => sameId(member.id, userId))
        ? s.currentConvMembers
        : [
            ...s.currentConvMembers,
            {
              ...friend,
              ...memberData,
              id: userId,
              userId,
              name: memberData.name ?? friend?.name ?? i18n.t('Thành viên'),
              avatarUrl: memberData.avatarUrl ?? friend?.avatarUrl,
              role: memberData.role ?? 'Member',
            },
          ],
      currentConvMembersError: null,
    }));
  },

  removeConvMembersLocal: (convId, userIds) => {
    if (!sameId(convId, get().currentConvId)) return;
    set((s) => ({
      currentConvMembers: s.currentConvMembers.filter(
        (member) => !userIds.some((userId) => sameId(member.id, userId)),
      ),
    }));
  },

  // Thao tác hội thoại: ghim, tắt thông báo, đánh dấu chưa đọc, xóa
  togglePinLocal: (convId) =>
    set((s) => ({
      conversations: sortConversations(
        s.conversations.map((c) => (sameId(c.id, convId) ? { ...c, pinned: !c.pinned } : c)),
      ),
    })),

  toggleMuteLocal: (convId) =>
    set((s) => ({
      conversations: s.conversations.map((c) =>
        sameId(c.id, convId) ? { ...c, muted: !c.muted } : c,
      ),
    })),

  markUnreadLocal: (convId) =>
    set((s) => ({
      conversations: s.conversations.map((c) =>
        sameId(c.id, convId) ? { ...c, unread: Math.max(1, c.unread || 0) } : c,
      ),
    })),

  removeConversation: (id) =>
    set((s) => ({ conversations: s.conversations.filter((c) => !sameId(c.id, id)) })),

  // ===== Quản lý thành viên nhóm =====
  loadConvMembers: async (convId) => {
    set({ currentConvMembersLoading: true, currentConvMembersError: null });
    try {
      const members = await chatApi.getMembers(convId);
      if (!Array.isArray(members)) throw new Error(i18n.t('Không thể tải danh sách thành viên'));
      set({ currentConvMembers: members, currentConvMembersError: null });
    } catch (error) {
      // Dùng dữ liệu thành viên đã có trong response hội thoại nếu endpoint riêng chưa có.
      const conv = get().conversations.find((item) => sameId(item.id, convId));
      if (Array.isArray(conv?.members)) {
        set({ currentConvMembers: conv.members, currentConvMembersError: null });
      } else {
        set({
          currentConvMembersError: getErrorMessage(
            error,
            i18n.t('Không thể tải danh sách thành viên'),
          ),
        });
      }
    } finally {
      set({ currentConvMembersLoading: false });
    }
  },

  setConvMembers: (members) => set({ currentConvMembers: members, currentConvMembersError: null }),

  removeConvMemberLocal: (memberId) =>
    set((s) => ({
      currentConvMembers: s.currentConvMembers.filter((m) => !sameId(m.id, memberId)),
    })),

  updateMemberRoleLocal: (convId, memberId, role) =>
    set((s) => ({
      currentConvMembers: sameId(convId, s.currentConvId)
        ? s.currentConvMembers.map((m) => (sameId(m.id, memberId) ? { ...m, role } : m))
        : s.currentConvMembers,
    })),

  toggleArchiveLocal: (convId) =>
    set((s) => ({
      conversations: s.conversations.map((c) =>
        sameId(c.id, convId) ? { ...c, archived: !c.archived } : c,
      ),
    })),
}));
