import axiosClient from './axiosClient';

const objectUrls = new Map();
const REVOKE_DELAY_MS = 60_000;

// Ảnh đại diện BE trả về dạng "/api/users/{id}/avatar/{file}" và cần token để xem.
// Thẻ <img> không gắn được header token, nên tải bằng axios rồi dùng blob URL (lưu cache theo đường dẫn).
const avatarUrls = new Map();

export function isProtectedApiPath(url) {
  return typeof url === 'string' && /^\/api\//i.test(url);
}

export function acquireAuthedImageUrl(apiPath) {
  let promise = avatarUrls.get(apiPath);
  if (!promise) {
    promise = axiosClient
      .get(apiPath.replace(/^\/api/i, ''), { responseType: 'blob' })
      .then(({ data }) => URL.createObjectURL(data))
      .catch((error) => {
        avatarUrls.delete(apiPath);
        throw error;
      });
    avatarUrls.set(apiPath, promise);
  }
  return promise;
}

export function acquireConversationFileUrl(conversationId, fileId) {
  const key = `${conversationId}:${fileId}`;
  let entry = objectUrls.get(key);

  if (!entry) {
    entry = { refs: 0, url: null, promise: null, revokeTimer: null };
    entry.promise = axiosClient
      .get(`/Conversations/${conversationId}/files/${fileId}`, { responseType: 'blob' })
      .then(({ data }) => {
        entry.url = URL.createObjectURL(data);
        return entry.url;
      })
      .catch((error) => {
        objectUrls.delete(key);
        throw error;
      });
    objectUrls.set(key, entry);
  }

  clearTimeout(entry.revokeTimer);
  entry.refs += 1;
  return entry.promise;
}

export function releaseConversationFileUrl(conversationId, fileId, { immediate = false } = {}) {
  const key = `${conversationId}:${fileId}`;
  const entry = objectUrls.get(key);
  if (!entry) return;

  entry.refs = Math.max(0, entry.refs - 1);
  if (entry.refs !== 0) return;
  clearTimeout(entry.revokeTimer);

  const revoke = () => {
    if (entry.refs !== 0 || objectUrls.get(key) !== entry) return;
    if (entry.url) URL.revokeObjectURL(entry.url);
    objectUrls.delete(key);
  };

  if (immediate) {
    if (entry.url) {
      revoke();
    } else {
      entry.promise.then(revoke, () => {
        if (objectUrls.get(key) === entry) objectUrls.delete(key);
      });
    }
    return;
  }

  entry.revokeTimer = setTimeout(() => {
    revoke();
  }, REVOKE_DELAY_MS);
}

// Tải file gốc của một tin (kèm token) thành File để gửi lại sang hội thoại khác (chuyển tiếp)
export async function fetchConversationFile(conversationId, fileId, fileName) {
  const { data } = await axiosClient.get(`/Conversations/${conversationId}/files/${fileId}`, {
    responseType: 'blob',
    timeout: 120000, // file lớn (video) cần lâu hơn mặc định 15 giây
  });
  return new File([data], fileName || 'connext-file', { type: data.type });
}

export async function downloadConversationFile(conversationId, fileId, fileName) {
  const url = await acquireConversationFileUrl(conversationId, fileId);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName || 'connext-file';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    releaseConversationFileUrl(conversationId, fileId);
  }
}
