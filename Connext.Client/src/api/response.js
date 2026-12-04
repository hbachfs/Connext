export function expectArrayResponse(data, endpoint) {
  if (!Array.isArray(data)) {
    throw new Error(
      `Phản hồi ${endpoint} không phải mảng; cần xác nhận schema response từ backend (TODO(API)).`,
    );
  }
  return data;
}

export function expectFriendRequestBuckets(data) {
  if (!Array.isArray(data?.received) || !Array.isArray(data?.sent)) {
    throw new Error('Phản hồi /Contacts/requests cần có received[] và sent[] (TODO(API)).');
  }
  return data;
}
