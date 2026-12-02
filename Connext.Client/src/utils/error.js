import i18n from '../i18n/index.js';

// Chuẩn hóa thông báo lỗi từ Axios / ASP.NET Core ProblemDetails thành chuỗi dễ đọc cho người dùng
export function getErrorMessage(error, fallback = i18n.t('Đã xảy ra lỗi, vui lòng thử lại')) {
  if (!error) return fallback;
  if (error.sessionExpired) return '';

  // Lỗi mạng (không kết nối được server)
  if (error.code === 'ERR_NETWORK' || (!error.response && error.request)) {
    return i18n.t('Không thể kết nối tới máy chủ. Vui lòng kiểm tra lại mạng.');
  }

  const data = error.response?.data;
  if (typeof data === 'string' && data.trim()) return data;

  if (data && typeof data === 'object') {
    // ASP.NET Core ValidationProblemDetails: { errors: { Field: ['msg'] } }
    if (data.errors && typeof data.errors === 'object') {
      const firstList = Object.values(data.errors).find((v) => Array.isArray(v) && v.length > 0);
      if (firstList) return firstList[0];
    }
    if (data.message) return data.message;
    if (data.detail) return data.detail;
    if (data.title) return data.title;
  }

  if (error.response?.status === 429) {
    return i18n.t('Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.');
  }

  if (error.message && !error.message.startsWith('Request failed with status code')) {
    return error.message;
  }
  return fallback;
}

export function isNetworkError(error) {
  return Boolean(error && (error.code === 'ERR_NETWORK' || (!error.response && error.request)));
}
