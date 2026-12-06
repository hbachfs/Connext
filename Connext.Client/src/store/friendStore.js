import { create } from 'zustand';
import * as friendApi from '../api/friendApi';
import { getErrorMessage } from '../utils/error';
import { sameId } from '../utils/format';
import i18n from '../i18n/index.js';

export const useFriendStore = create((set) => ({
  friends: [],
  onlineStatuses: {},
  requests: [], // lời mời đã nhận
  sentRequests: [], // lời mời đã gửi
  suggestions: [], // gợi ý kết bạn
  blockedUsers: [], // người dùng đã chặn
  loading: false,
  error: null,
  requestsError: null,
  suggestionsError: null,
  blockedUsersError: null,

  loadFriends: async () => {
    set({ loading: true, error: null });
    try {
      const friends = (await friendApi.getFriends()) ?? [];
      set({ friends, loading: false, error: null });
    } catch (err) {
      set({
        loading: false,
        error: getErrorMessage(err, i18n.t('Không tải được danh sách bạn bè')),
      });
    }
  },

  loadRequests: async () => {
    try {
      const { received, sent } = (await friendApi.getFriendRequests()) ?? {
        received: [],
        sent: [],
      };
      set({ requests: received, sentRequests: sent, requestsError: null });
    } catch (err) {
      const message = getErrorMessage(err, i18n.t('Không tải được lời mời kết bạn'));
      set({ requestsError: message });
    }
  },

  loadSentRequests: async () => {
    try {
      const sentRequests = (await friendApi.getSentFriendRequests()) ?? [];
      set({ sentRequests, requestsError: null });
    } catch (err) {
      set({ requestsError: getErrorMessage(err, i18n.t('Không tải được lời mời đã gửi')) });
    }
  },

  loadSuggestions: async () => {
    try {
      const suggestions = (await friendApi.getFriendSuggestions()) ?? [];
      set({ suggestions, suggestionsError: null });
    } catch (err) {
      set({ suggestionsError: getErrorMessage(err, i18n.t('Không tải được gợi ý kết bạn')) });
    }
  },

  loadBlockedUsers: async () => {
    try {
      const blockedUsers = (await friendApi.getBlockedUsers()) ?? [];
      set({ blockedUsers, blockedUsersError: null });
    } catch (err) {
      set({ blockedUsersError: getErrorMessage(err, i18n.t('Không tải được danh sách đã chặn')) });
    }
  },

  setFriends: (friends) => set({ friends }),
  setRequests: (requests) => set({ requests }),

  removeFriend: (id) => set((s) => ({ friends: s.friends.filter((f) => !sameId(f.id, id)) })),

  removeRequest: (id) => set((s) => ({ requests: s.requests.filter((r) => !sameId(r.id, id)) })),

  acceptRequest: (id) =>
    set((s) => {
      const req = s.requests.find((r) => sameId(r.id, id));
      return {
        requests: s.requests.filter((r) => !sameId(r.id, id)),
        friends: req ? [...s.friends, { ...req, id: req.userId ?? req.id }] : s.friends,
      };
    }),

  addSentRequest: (user) =>
    set((s) => ({
      sentRequests: s.sentRequests.some((r) => sameId(r.userId ?? r.id, user.id))
        ? s.sentRequests
        : [
            {
              ...user,
              id: user.requestId ?? user.id,
              requestId: user.requestId,
              userId: user.userId ?? user.id,
            },
            ...s.sentRequests,
          ],
      suggestions: s.suggestions.filter((sug) => !sameId(sug.id, user.id)),
    })),

  cancelSentRequestLocal: (requestId) =>
    set((s) => ({
      sentRequests: s.sentRequests.filter(
        (r) => !sameId(r.id, requestId) && !sameId(r.userId, requestId),
      ),
    })),

  dismissSuggestionLocal: (userId) =>
    set((s) => ({
      suggestions: s.suggestions.filter((u) => !sameId(u.id, userId)),
    })),

  blockUserLocal: (user) =>
    set((s) => ({
      friends: s.friends.filter((f) => !sameId(f.id, user.id)),
      blockedUsers: s.blockedUsers.some((b) => sameId(b.id, user.id))
        ? s.blockedUsers
        : [user, ...s.blockedUsers],
    })),

  unblockUserLocal: (userId) =>
    set((s) => ({
      blockedUsers: s.blockedUsers.filter((b) => !sameId(b.id, userId)),
    })),

  setOnline: (userId, online) =>
    set((s) => {
      const onlineStatuses = {
        ...s.onlineStatuses,
        [String(userId).toLowerCase()]: online,
      };
      return {
        onlineStatuses,
        friends: s.friends.map((friend) =>
          sameId(friend.userId, userId)
            ? {
                ...friend,
                online,
                status: i18n.t(online ? 'Đang hoạt động' : 'Ngoại tuyến'),
              }
            : friend,
        ),
      };
    }),

  addRequestLocal: (request) =>
    set((s) => ({
      requests: s.requests.some((item) => sameId(item.id, request.id))
        ? s.requests
        : [request, ...s.requests],
    })),

  removeFriendByUserId: (userId) =>
    set((s) => ({ friends: s.friends.filter((friend) => !sameId(friend.userId, userId)) })),
}));
