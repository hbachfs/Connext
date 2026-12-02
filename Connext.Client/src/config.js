// Bật true khi đã nối xong API đăng nhập: chưa có token thì các trang trong app sẽ bị đẩy về /login.
// Để false để xem giao diện tự do (giống bản HTML cũ).
export const REQUIRE_AUTH = false;

export const ENABLE_IMAGE_COMPRESSION = true;

// Gọi mà không ai bắt máy sau bao lâu thì tự hủy (ms)
export const RING_TIMEOUT_MS = 30000;
