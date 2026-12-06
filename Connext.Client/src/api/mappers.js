import { useAuthStore } from '../store/authStore';
import { sameId } from '../utils/format';

export const REACTION_TO_EMOJI = Object.freeze({
  Like: '👍',
  Love: '❤️',
  Haha: '😆',
  Wow: '😮',
  Sad: '😢',
  Angry: '😡',
});

export const EMOJI_TO_REACTION = Object.freeze(
  Object.fromEntries(Object.entries(REACTION_TO_EMOJI).map(([name, emoji]) => [emoji, name])),
);

const MESSAGE_TYPE_TO_UI = Object.freeze({
  Text: 'text',
  Image: 'image',
  File: 'file',
  Call: 'system',
  Poll: 'poll',
});

// Thứ tự giống enum MessageType của BE: Text = 0, Image = 1, File = 2, Call = 3, Poll = 4.
// BE chưa bật JsonStringEnumConverter nên REST và SignalR trả/nhận số; vẫn nhận cả dạng chữ.
const MESSAGE_TYPE_NAMES = Object.freeze(['Text', 'Image', 'File', 'Call', 'Poll']);

function toUiMessageType(value) {
  const name = typeof value === 'number' ? MESSAGE_TYPE_NAMES[value] : value;
  return MESSAGE_TYPE_TO_UI[name];
}

const MESSAGE_TYPE_TO_API = Object.freeze({
  text: 0,
  image: 1,
  file: 2,
});

// Gửi số để BE đọc được dù có hay không có JsonStringEnumConverter
export function toApiMessageType(type) {
  const apiType = MESSAGE_TYPE_TO_API[type];
  if (apiType === undefined) throw new Error(`Loại tin nhắn "${type}" chưa được backend hỗ trợ`);
  return apiType;
}

function mapReactions(reactions, currentUserId) {
  if (!reactions || typeof reactions !== 'object') return [];

  if (Array.isArray(reactions)) {
    return reactions.map((reaction) => ({
      ...reaction,
      emoji: REACTION_TO_EMOJI[reaction.name] ?? reaction.emoji,
      userIds: reaction.userIds ?? [],
      count: reaction.userIds?.length ?? reaction.count ?? 0,
      mine:
        reaction.userIds?.some((userId) => sameId(userId, currentUserId)) ?? Boolean(reaction.mine),
    }));
  }

  return Object.entries(reactions)
    .filter(([name]) => REACTION_TO_EMOJI[name])
    .map(([name, userIds]) => {
      const ids = Array.isArray(userIds) ? userIds : [];
      return {
        name,
        emoji: REACTION_TO_EMOJI[name],
        userIds: ids,
        count: ids.length,
        mine: ids.some((userId) => sameId(userId, currentUserId)),
      };
    });
}

export function mapPoll(raw) {
  if (!raw) return null;
  const options = (raw.options ?? []).map((option) => ({
    id: option.id,
    text: option.text,
    votesCount: option.voteCount ?? 0,
    percentage: option.percentage ?? 0,
    votedByMe: sameId(raw.myVoteOptionId, option.id),
  }));
  return {
    ...raw,
    id: raw.id,
    question: raw.question,
    options,
    totalVotes: raw.totalVotes ?? options.reduce((total, option) => total + option.votesCount, 0),
    myVoteOptionId: raw.myVoteOptionId ?? null,
    conversationId: raw.conversationId,
    messageId: raw.messageId,
  };
}

export function mapMessage(raw, conversationId) {
  if (!raw) return null;
  const type = toUiMessageType(raw.type);
  if (!type) throw new Error(`Kiểu tin nhắn từ máy chủ không hợp lệ: ${raw.type}`);

  const currentUserId = useAuthStore.getState().user?.id;
  const poll = mapPoll(raw.poll);
  const deliveredToUserIds = raw.deliveredToUserIds ?? [];
  const mine = sameId(raw.senderId, currentUserId);
  const reply = raw.replyToMessage;

  return {
    ...raw,
    id: raw.id,
    conversationId: raw.conversationId ?? poll?.conversationId ?? conversationId ?? null,
    senderId: raw.senderId,
    senderName: raw.senderDisplayName ?? '',
    content: raw.content ?? '',
    type,
    time: raw.createdAt,
    mine,
    // Đã có người đọc → "Đã xem"; đã tới máy người nhận → "Đã nhận"; còn lại → "Đã gửi"
    status: mine
      ? (raw.readByUserIds ?? []).length > 0
        ? 'seen'
        : deliveredToUserIds.length > 0
          ? 'delivered'
          : 'sent'
      : null,
    deliveredToUserIds,
    reactions: mapReactions(raw.reactions, currentUserId),
    // Tin Image/File của BE có media { id, fileName, size }
    mediaId: raw.mediaId ?? raw.media?.id ?? null,
    fileName: raw.fileName ?? raw.media?.fileName,
    fileSize: raw.fileSize ?? raw.media?.size,
    replyTo: reply
      ? {
          id: reply.id,
          senderName: reply.senderDisplayName ?? '',
          content: reply.content ?? '',
          type: toUiMessageType(reply.type) ?? 'text',
        }
      : null,
    recalled: Boolean(raw.isDeleted),
    pinned: Boolean(raw.isPinned),
    edited: Boolean(raw.editedAt),
    editedAt: raw.editedAt,
    mentionedUserIds: raw.mentionedUserIds ?? [],
    poll,
  };
}

export function mapConversation(raw) {
  if (!raw) return null;
  const last = raw.lastMessage;
  // type = 0 (Text) là falsy nên phải so với null, không dùng last?.type ?
  const lastMessageType = last?.type != null ? toUiMessageType(last.type) : undefined;
  const members = Array.isArray(raw.members)
    ? raw.members.map((member) => ({
        ...member,
        id: member.userId ?? member.id,
        userId: member.userId ?? member.id,
        name: member.displayName ?? member.name ?? '',
        role: member.role,
      }))
    : raw.members;
  const currentUserId = useAuthStore.getState().user?.id;
  const peer =
    !raw.isGroup && currentUserId != null && Array.isArray(members)
      ? members.find((member) => !sameId(member.id, currentUserId))
      : null;
  return {
    ...raw,
    id: raw.id,
    name: raw.name,
    avatarUrl: raw.avatarUrl,
    isGroup: Boolean(raw.isGroup),
    unread: raw.unreadCount ?? 0,
    members,
    recipientId: raw.recipientId ?? peer?.id,
    lastMessage: last
      ? {
          ...last,
          content: last.content ?? '',
          time: last.createdAt,
          type: lastMessageType,
        }
      : null,
  };
}

export function mapFriend(raw) {
  if (!raw) return null;
  const userId = raw.userId ?? raw.id;
  const name = raw.displayName ?? '';
  return {
    ...raw,
    id: userId,
    userId,
    friendshipId: raw.id,
    name,
    phone: raw.phoneNumber ?? '',
    online: Boolean(raw.isOnline),
    status: raw.isOnline ? 'Đang hoạt động' : 'Ngoại tuyến',
  };
}

export function mapFriendRequest(raw) {
  if (!raw) return null;
  return {
    ...raw,
    id: raw.requestId,
    requestId: raw.requestId,
    userId: raw.userId,
    name: raw.displayName ?? '',
    phone: raw.phoneNumber ?? '',
    createdAt: raw.createdAt,
  };
}

export function mapAuthResponse(raw) {
  if (!raw) return null;
  return {
    token: raw.token,
    user: {
      id: raw.userId,
      phone: raw.phoneNumber ?? '',
      phoneNumber: raw.phoneNumber ?? '',
      fullName: raw.displayName ?? '',
      displayName: raw.displayName ?? '',
      avatarUrl: raw.avatarUrl ?? '',
      // BE bật cờ này cho tài khoản mới đăng ký (đang dùng mật khẩu tạm)
      mustChangePassword: raw.mustChangePassword === true,
    },
  };
}

export function mapMedia(raw) {
  if (!raw) return null;
  return {
    ...raw,
    id: raw.id,
    kind: raw.kind?.toLowerCase(),
    fileName: raw.fileName,
    fileSize: raw.size ?? 0,
    uploadedById: raw.uploadedById,
    createdAt: raw.createdAt,
    downloadUrl: raw.downloadUrl ?? null,
    linkUrl: raw.linkUrl ?? null,
  };
}
