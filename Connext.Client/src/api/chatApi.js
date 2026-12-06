import axiosClient from './axiosClient';
import i18n from '../i18n/index.js';
import { EMOJI_TO_REACTION, mapConversation, mapMedia, mapMessage, mapPoll } from './mappers';
import { expectArrayResponse } from './response';
import { markConvDeleted, setConvFlag } from '../store/convPrefs';

export { mapConversation as normalizeConversation, mapMessage as normalizeMessage };

// GET /api/Conversations
export async function getConversations() {
  const { data } = await axiosClient.get('/Conversations');
  return expectArrayResponse(data, '/Conversations').map(mapConversation).filter(Boolean);
}

// GET /api/Conversations/{conversationId}/messages?pageSize=20&before={messageId}
// BE mới trả { items, hasMore, nextCursor } (items xếp cũ → mới); BE cũ trả thẳng một mảng.
// Nhận cả hai dạng và luôn trả về { items, hasMore, nextCursor }.
export async function getMessages(convId, pageSize = 20, before = null) {
  const params = { pageSize };
  if (before != null) params.before = before;
  const { data } = await axiosClient.get(`/Conversations/${convId}/messages`, { params });
  const page = Array.isArray(data) ? null : data;
  const items = expectArrayResponse(page ? page.items : data, '/Conversations/{id}/messages')
    .map((message) => mapMessage(message, convId))
    .filter(Boolean);
  return {
    items,
    // BE cũ không phân trang nên coi như đã tải hết
    hasMore: page?.hasMore === true,
    nextCursor: page?.nextCursor ?? items[0]?.id ?? null,
  };
}

// POST /api/Conversations/{conversationId}/files (multipart/form-data, field: file)
// BE mới tự tạo tin nhắn Image/File và trả về tin nhắn đó (có trường media).
// BE cũ chỉ trả thông tin file. Luôn trả về { message, media } để ChatPanel xử lý cả hai.
export async function uploadFile(convId, file, onUploadProgress) {
  const form = new FormData();
  // Ảnh sau khi nén là Blob: phải truyền tên file, nếu không trình duyệt gửi tên "blob"
  // (không có đuôi .png/.jpg) và BE từ chối vì không nhận ra định dạng
  form.append('file', file, file.name);
  const { data } = await axiosClient.post(`/Conversations/${convId}/files`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  });
  if (data?.media) return { message: mapMessage(data, convId), media: mapMedia(data.media) };
  return { message: null, media: mapMedia(data) };
}

// POST /api/Conversations/{conversationId}/read
export async function markConversationRead(convId) {
  await axiosClient.post(`/Conversations/${convId}/read`);
}

// DELETE /api/Conversations/{conversationId}/messages/{messageId} — thu hồi bởi người gửi
export async function deleteMessage(convId, messageId) {
  await axiosClient.delete(`/Conversations/${convId}/messages/${messageId}`);
}

// DELETE /api/Conversations/{convId}/messages/{messageId}/for-me — ẩn tin chỉ ở phía mình (lưu ở BE)
export async function deleteMessageForMe(convId, messageId) {
  await axiosClient.delete(`/Conversations/${convId}/messages/${messageId}/for-me`);
}

// POST /api/Conversations/{conversationId}/messages/{messageId}/reactions — body: { emoji }
export async function addReaction(convId, messageId, emoji) {
  const reaction = EMOJI_TO_REACTION[emoji] ?? emoji;
  if (!['Like', 'Love', 'Haha', 'Wow', 'Sad', 'Angry'].includes(reaction)) {
    throw new Error(i18n.t('Biểu tượng cảm xúc này chưa được backend hỗ trợ'));
  }
  const { data } = await axiosClient.post(
    `/Conversations/${convId}/messages/${messageId}/reactions`,
    {
      emoji: reaction,
    },
  );
  return data;
}

// DELETE /api/Conversations/{conversationId}/messages/{messageId}/reactions?emoji=...
export async function removeReaction(convId, messageId, emoji) {
  const reaction = EMOJI_TO_REACTION[emoji] ?? emoji;
  if (!['Like', 'Love', 'Haha', 'Wow', 'Sad', 'Angry'].includes(reaction)) {
    throw new Error(i18n.t('Biểu tượng cảm xúc này chưa được backend hỗ trợ'));
  }
  const { data } = await axiosClient.delete(
    `/Conversations/${convId}/messages/${messageId}/reactions`,
    {
      params: { emoji: reaction },
    },
  );
  return data;
}

// POST /api/Conversations/{conversationId}/messages/{messageId}/pin
export async function pinMessage(convId, messageId) {
  const { data } = await axiosClient.post(`/Conversations/${convId}/messages/${messageId}/pin`);
  return data;
}

// DELETE /api/Conversations/{conversationId}/messages/{messageId}/pin
export async function unpinMessage(convId, messageId) {
  const { data } = await axiosClient.delete(`/Conversations/${convId}/messages/${messageId}/pin`);
  return data;
}

// GET /api/Conversations/{conversationId}/pins
export async function getPinnedMessages(convId) {
  const { data } = await axiosClient.get(`/Conversations/${convId}/pins`);
  return expectArrayResponse(data, '/Conversations/{id}/pins')
    .map((message) => mapMessage(message, convId))
    .filter(Boolean);
}

// POST /api/Conversations/{conversationId}/polls — body: { question, options }
export async function createPoll(convId, { question, options }) {
  const { data } = await axiosClient.post(`/Conversations/${convId}/polls`, { question, options });
  return mapPoll(data);
}

// GET /api/Conversations/{conversationId}/polls/{pollId}
export async function getPoll(convId, pollId) {
  const { data } = await axiosClient.get(`/Conversations/${convId}/polls/${pollId}`);
  return mapPoll(data);
}

// POST /api/Conversations/{conversationId}/polls/{pollId}/vote — body: { optionId }
export async function votePoll(convId, pollId, optionId) {
  const { data } = await axiosClient.post(`/Conversations/${convId}/polls/${pollId}/vote`, {
    optionId,
  });
  return mapPoll(data);
}

// POST /api/Conversations/{conversationId}/members — body: { userId }
export async function addToGroup(convId, userId) {
  const { data } = await axiosClient.post(`/Conversations/${convId}/members`, { userId });
  return data;
}

// DELETE /api/Conversations/{conversationId}/members/{memberId}
export async function removeGroupMember(convId, memberId) {
  await axiosClient.delete(`/Conversations/${convId}/members/${memberId}`);
}

// PUT /api/Conversations/{conversationId}/members/{memberId}/role — body: { role: 'Member' | 'Admin' }
export async function changeMemberRole(convId, memberId, role) {
  const { data } = await axiosClient.put(`/Conversations/${convId}/members/${memberId}/role`, {
    role,
  });
  return data;
}

// DELETE /api/Conversations/{conversationId} — giải tán nhóm (chỉ trưởng nhóm).
// BE xóa nhóm và báo realtime ConversationMemberRemoved cho mọi thành viên.
export async function disbandGroup(convId) {
  await axiosClient.delete(`/Conversations/${convId}`);
}

// POST /api/Conversations/{conversationId}/leave
export async function leaveGroup(convId) {
  await axiosClient.post(`/Conversations/${convId}/leave`);
}

// PUT /api/Conversations/{conversationId} — body: { name }
export async function renameConversation(convId, name) {
  const { data } = await axiosClient.put(`/Conversations/${convId}`, { name });
  return data;
}

// PUT /api/Conversations/{conversationId}/avatar — body: { avatarUrl }
export async function updateGroupAvatar(convId, avatarUrl) {
  const { data } = await axiosClient.put(`/Conversations/${convId}/avatar`, { avatarUrl });
  return data;
}

// GET /api/Conversations/{conversationId}/media?kind=image|file
export async function getConversationMedia(convId, kind) {
  const { data } = await axiosClient.get(`/Conversations/${convId}/media`, {
    params: kind ? { kind } : undefined,
  });
  return expectArrayResponse(data, '/Conversations/{id}/media').map(mapMedia).filter(Boolean);
}

// POST /api/Conversations/groups — body: { name, memberIds }
export async function createGroup({ name, memberIds }) {
  const { data } = await axiosClient.post('/Conversations/groups', { name, memberIds });
  return mapConversation(data) ?? data;
}

// POST /api/Conversations/direct/{friendId}
export async function getOrCreateDirectConversation(friendId) {
  const { data } = await axiosClient.post(`/Conversations/direct/${friendId}`);
  return mapConversation(data) ?? data;
}

// ===== Các API chưa có trong hợp đồng (giữ TODO(API) rõ input/output) =====

// PUT /api/Conversations/{convId}/messages/{messageId} — body: { content }
// BE trả về tin đã sửa và báo realtime "MessageEdited" cho cả hội thoại
export async function editMessage(convId, messageId, content) {
  const { data } = await axiosClient.put(`/Conversations/${convId}/messages/${messageId}`, {
    content,
  });
  return mapMessage(data, convId);
}

// GET /api/Conversations/{convId}/messages/search?query= — tìm tin chữ trong hội thoại
export async function searchMessages(convId, query) {
  const { data } = await axiosClient.get(`/Conversations/${convId}/messages/search`, {
    params: { query },
  });
  return expectArrayResponse(data, '/Conversations/{id}/messages/search')
    .map((message) => mapMessage(message, convId))
    .filter(Boolean);
}

// GET /api/Messages/search?query= — tìm tin chữ trên mọi hội thoại của mình
// Output: Array<{ convId, convName, messageId, content, time, senderName }>
export async function searchGlobalMessages(query) {
  const { data } = await axiosClient.get('/Messages/search', { params: { query } });
  return expectArrayResponse(data, '/Messages/search').map((hit) => ({
    convId: hit.conversationId,
    convName: hit.conversationName,
    messageId: hit.messageId,
    content: hit.content,
    time: hit.createdAt,
    senderName: hit.senderDisplayName,
  }));
}

// BE chưa có API ghim/tắt thông báo/chưa đọc/lưu trữ/xóa hội thoại: lưu trên trình duyệt
// theo từng tài khoản (store/convPrefs.js). Khi BE có API, gọi API ở đây thay cho convPrefs.
// Ghim / bỏ ghim hội thoại. Input: convId, pinned | Output: { pinned }
export async function pinConversation(convId, pinned = true) {
  setConvFlag('pinned', convId, pinned);
  return { pinned };
}

// Tắt / bật thông báo hội thoại. Input: convId, muted | Output: { muted }
export async function muteConversation(convId, muted = true) {
  setConvFlag('muted', convId, muted);
  return { muted };
}

// Đánh dấu hội thoại chưa đọc (tự bỏ khi mở lại hội thoại). Input: convId
export async function markConversationUnread(convId) {
  setConvFlag('unread', convId, true);
}

// Lưu trữ / bỏ lưu trữ hội thoại. Input: convId, archived | Output: { archived }
export async function archiveConversation(convId, archived = true) {
  setConvFlag('archived', convId, archived);
  return { archived };
}

// PUT /api/Conversations/{convId}/avatar/upload (multipart, field: file) → { avatarUrl }
// Chỉ quản trị viên; ảnh xem qua API cần token (Avatar tự tải kèm token)
export async function uploadGroupAvatar(convId, file) {
  const form = new FormData();
  form.append('file', file, file.name);
  const { data } = await axiosClient.put(`/Conversations/${convId}/avatar/upload`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

// GET /api/Conversations/{convId}/members
// Output: Array<{ id, userId, name, avatarUrl?, role: 'Admin' | 'Member', online }>
export async function getMembers(convId) {
  const { data } = await axiosClient.get(`/Conversations/${convId}/members`);
  return expectArrayResponse(data, '/Conversations/{id}/members').map((member) => ({
    ...member,
    id: member.userId,
    userId: member.userId,
    name: member.displayName ?? '',
    avatarUrl: member.avatarUrl,
    role: member.role,
    isOwner: Boolean(member.isOwner), // người tạo nhóm
    online: Boolean(member.isOnline),
  }));
}

// Xóa hội thoại phía mình: ẩn hội thoại và tin cũ; có tin mới thì hội thoại hiện lại
export async function deleteConversation(convId) {
  markConvDeleted(convId);
}
