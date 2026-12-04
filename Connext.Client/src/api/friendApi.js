import axiosClient from './axiosClient';
import i18n from '../i18n/index.js';
import { mapFriend, mapFriendRequest } from './mappers';
import { expectArrayResponse, expectFriendRequestBuckets } from './response';

// GET /api/Contacts/friends
export async function getFriends() {
  const { data } = await axiosClient.get('/Contacts/friends');
  return expectArrayResponse(data, '/Contacts/friends').map(mapFriend).filter(Boolean);
}

// GET /api/Contacts/requests — trả cả danh sách received và sent
export async function getFriendRequests() {
  const { data } = await axiosClient.get('/Contacts/requests');
  const requests = expectFriendRequestBuckets(data);
  return {
    received: requests.received.map(mapFriendRequest).filter(Boolean),
    sent: requests.sent.map(mapFriendRequest).filter(Boolean),
  };
}

// GET /api/Contacts/search?query=... — xác định chính xác số điện thoại trong tối đa 20 kết quả
export async function searchUserByPhone(query) {
  const { data } = await axiosClient.get('/Contacts/search', { params: { query } });
  const wanted = String(query).replace(/\D/g, '');
  const results = expectArrayResponse(data, '/Contacts/search');
  const item = results.find(
    (result) => String(result.phoneNumber ?? '').replace(/\D/g, '') === wanted,
  );
  if (!item) return null;
  return {
    ...item,
    id: item.id,
    userId: item.id,
    name: item.displayName ?? '',
    phone: item.phoneNumber ?? '',
    online: false,
    relationship: item.isFriend ? 'friend' : 'unknown',
  };
}

// POST /api/Contacts/request — body: { phoneNumber }
export async function sendFriendRequest({ phone, phoneNumber }) {
  const { data } = await axiosClient.post('/Contacts/request', {
    phoneNumber: phoneNumber ?? phone,
  });
  return data;
}

// POST /api/Contacts/respond — body: { requestId, accept: true }
export async function acceptFriendRequest(requestId) {
  const { data } = await axiosClient.post('/Contacts/respond', { requestId, accept: true });
  return data;
}

// POST /api/Contacts/respond — body: { requestId, accept: false }
export async function declineFriendRequest(requestId) {
  const { data } = await axiosClient.post('/Contacts/respond', { requestId, accept: false });
  return data;
}

// DELETE /api/Contacts/friends/{friendId}
export async function unfriend(friendId) {
  // friendId ở đây là userId, không phải khóa FriendshipResponseDto.id
  await axiosClient.delete(`/Contacts/friends/${friendId}`);
}

// POST /api/Contacts/blocks/{userId}
export async function blockUser(userId) {
  await axiosClient.post(`/Contacts/blocks/${userId}`);
}

// DELETE /api/Contacts/blocks/{userId}
export async function unblockUser(userId) {
  await axiosClient.delete(`/Contacts/blocks/${userId}`);
}

// GET /api/Contacts/requests — danh sách lời mời đã gửi nằm trong field `sent`
export async function getSentFriendRequests() {
  const { data } = await axiosClient.get('/Contacts/requests');
  return expectFriendRequestBuckets(data).sent.map(mapFriendRequest).filter(Boolean);
}

// ===== Các API chưa có trong hợp đồng =====

// TODO(API): Thu hồi lời mời kết bạn đã gửi.
// Input: requestId (uuid) | Output: 200 OK
export async function cancelFriendRequest(requestId) {
  void requestId;
  // await axiosClient.delete(`/Contacts/requests/${requestId}`);
  throw new Error(i18n.t('Backend chưa có API thu hồi lời mời kết bạn'));
}

// TODO(API): Lấy danh sách gợi ý kết bạn.
// Input: none | Output: Array<{ id, name, phone?, mutualFriends?, avatarUrl? }>
export async function getFriendSuggestions() {
  // const { data } = await axiosClient.get('/Contacts/suggestions');
  // return (data ?? []).map(mapFriend);
  throw new Error(i18n.t('Backend chưa có API gợi ý kết bạn'));
}

// TODO(API): Lấy danh sách người dùng đã chặn (Swagger mới có POST/DELETE /api/Contacts/blocks/{userId}).
// Input: none | Output: Array<{ id, name, phone?, avatarUrl? }>
export async function getBlockedUsers() {
  // const { data } = await axiosClient.get('/Contacts/blocks');
  // return (data ?? []).map(mapFriend);
  throw new Error(i18n.t('Backend chưa có API lấy danh sách người bị chặn'));
}
