import axiosClient from './axiosClient';
import i18n from '../i18n/index.js';
import { EMOJI_TO_REACTION, mapConversation, mapMedia, mapMessage, mapPoll } from './mappers';
import { expectArrayResponse } from './response';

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

// TODO(API): Xóa tin nhắn chỉ ở phía người dùng hiện tại (DELETE hiện tại là thu hồi toàn cục).
// Input: convId, messageId | Output: 204; đề xuất DELETE /api/Conversations/{convId}/messages/{messageId}/for-me
export async function deleteMessageForMe(convId, messageId) {
  void convId;
  void messageId;
  // await axiosClient.delete(`/Conversations/${convId}/messages/${messageId}/for-me`);
  throw new Error(i18n.t('Backend chưa có API xóa tin nhắn chỉ ở phía bạn'));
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

// TODO(API): Chỉnh sửa nội dung tin nhắn đã gửi.
// Input: convId (uuid), messageId (uuid), content (string) | Output: { id, content, editedAt }
export async function editMessage(convId, messageId, content) {
  void convId;
  void messageId;
  void content;
  // const { data } = await axiosClient.put(`/Conversations/${convId}/messages/${messageId}`, { content });
  // return data;
  throw new Error(i18n.t('Backend chưa có API chỉnh sửa tin nhắn'));
}

// TODO(API): Tìm kiếm tin nhắn trong một hội thoại trên server.
// Input: convId (uuid), query (string) | Output: Message[]
export async function searchMessages(convId, query) {
  void convId;
  void query;
  // const { data } = await axiosClient.get(`/Conversations/${convId}/messages/search`, { params: { query } });
  // return expectArrayResponse(data, '/Conversations/{id}/messages/search').map(mapMessage);
  throw new Error(i18n.t('Backend chưa có API tìm kiếm tin nhắn'));
}

// TODO(API): Tìm kiếm tin nhắn toàn cục trên tất cả hội thoại.
// Input: query (string) | Output: Array<{ convId, convName, messageId, content, time }>
export async function searchGlobalMessages(query) {
  void query;
  // const { data } = await axiosClient.get('/Messages/search', { params: { query } });
  // return data ?? [];
  throw new Error(i18n.t('Backend chưa có API tìm kiếm tin nhắn toàn cục'));
}

// TODO(API): Ghim / bỏ ghim hội thoại.
// Input: convId (uuid), pinned (boolean) | Output: { pinned: boolean }
export async function pinConversation(convId, pinned = true) {
  void convId;
  void pinned;
  // await axiosClient.put(`/Conversations/${convId}/pin`, { pinned });
  throw new Error(i18n.t('Backend chưa có API ghim hội thoại'));
}

// TODO(API): Tắt / bật thông báo hội thoại.
// Input: convId (uuid), muted (boolean) | Output: { muted: boolean }
export async function muteConversation(convId, muted = true) {
  void convId;
  void muted;
  // await axiosClient.put(`/Conversations/${convId}/mute`, { muted });
  throw new Error(i18n.t('Backend chưa có API tắt thông báo hội thoại'));
}

// TODO(API): Đánh dấu hội thoại chưa đọc.
// Input: convId (uuid) | Output: 200 OK
export async function markConversationUnread(convId) {
  void convId;
  // await axiosClient.post(`/Conversations/${convId}/unread`);
  throw new Error(i18n.t('Backend chưa có API đánh dấu hội thoại chưa đọc'));
}

// TODO(API): Lưu trữ / bỏ lưu trữ hội thoại.
// Input: convId (uuid), archived (boolean) | Output: { archived: boolean }
export async function archiveConversation(convId, archived = true) {
  void convId;
  void archived;
  // await axiosClient.put(`/Conversations/${convId}/archive`, { archived });
  throw new Error(i18n.t('Backend chưa có API lưu trữ hội thoại'));
}

// TODO(API): Lấy danh sách thành viên nhóm (nếu GET /api/Conversations chưa trả kèm `members`).
// Input: convId (uuid) | Output: Array<{ id, name, avatarUrl?, role: 'Admin' | 'Member', online? }>
export async function getMembers(convId) {
  void convId;
  // const { data } = await axiosClient.get(`/Conversations/${convId}/members`);
  // return data ?? [];
  throw new Error(i18n.t('Backend chưa có API liệt kê thành viên nhóm'));
}

// TODO(API): Xóa hội thoại phía người dùng hiện tại.
// Input: convId (uuid) | Output: 200 OK
export async function deleteConversation(convId) {
  void convId;
  // await axiosClient.delete(`/Conversations/${convId}`);
  throw new Error(i18n.t('Backend chưa có API xóa hội thoại'));
}
