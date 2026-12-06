export const HUB_METHOD = Object.freeze({
  sendMessage: 'SendMessage',
  typing: 'Typing',
  acknowledgeDelivered: 'AcknowledgeDelivered',
  recallMessage: 'RecallMessage',
  addReaction: 'AddReaction',
  removeReaction: 'RemoveReaction',
  inviteCall: 'InviteCall',
  answerCall: 'AnswerCall',
  sendSignal: 'SendSignal',
  sendIceCandidate: 'SendIceCandidate',
  endCall: 'EndCall',
  getIceServers: 'GetIceServers',
  joinConversation: 'JoinConversation',
});

export const HUB_EVENT = Object.freeze({
  receiveMessage: 'ReceiveMessage',
  messageMentioned: 'MessageMentioned',
  typing: 'Typing',
  messageDelivered: 'MessageDelivered',
  messagesRead: 'MessagesRead',
  messageEdited: 'MessageEdited',
  messageRecalled: 'MessageRecalled',
  onlineChanged: 'OnlineChanged',
  reactionAdded: 'ReactionAdded',
  reactionRemoved: 'ReactionRemoved',
  messagePinned: 'MessagePinned',
  messageUnpinned: 'MessageUnpinned',
  pollCreated: 'PollCreated',
  pollVoted: 'PollVoted',
  conversationCreated: 'ConversationCreated',
  conversationMemberAdded: 'ConversationMemberAdded',
  conversationMemberRemoved: 'ConversationMemberRemoved',
  conversationRemoved: 'ConversationRemoved',
  conversationRenamed: 'ConversationRenamed',
  conversationMemberRoleChanged: 'ConversationMemberRoleChanged',
  groupAvatarUpdated: 'GroupAvatarUpdated',
  callIncoming: 'CallIncoming',
  callAnswered: 'CallAnswered',
  callBusy: 'CallBusy',
  callNoAnswer: 'CallNoAnswer',
  callEnded: 'CallEnded',
  offer: 'offer',
  answer: 'answer',
  iceCandidate: 'IceCandidate',
});

// TODO(HUB): Chưa có EditMessage / MessageEdited.
// Đề xuất method EditMessage(conversationId, messageId, content) và event MessageEdited(message).
// TODO(HUB): Chưa có event ConversationRead(conversationId, userId, readAt) cho trạng thái "đã xem".
// TODO(HUB): Chưa có FriendRequestReceived / FriendRequestResponded cho lời mời kết bạn realtime.
// TODO(HUB): Chưa có event ghim/tắt thông báo/lưu trữ hội thoại, thay đổi cài đặt hoặc bị chặn.
// TODO(HUB): ReceiveMessage/PollCreated/MessageMentioned cần conversationId để client định tuyến an toàn.
// TODO(HUB): CallIncoming cần callType ('audio' | 'video') để UI báo đúng loại trước khi trả lời.
// TODO(HUB): Cần LeaveConversation(conversationId) để rời nhóm realtime cũ khi chuyển hội thoại.
