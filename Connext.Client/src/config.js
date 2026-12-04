// Chưa có token thì các trang trong app sẽ bị đẩy về /login.
// Chỉ tạm đặt false khi muốn xem giao diện mà không đăng nhập; không deploy bản false.
export const REQUIRE_AUTH = true;

export const ENABLE_IMAGE_COMPRESSION = true;

// Gọi mà không ai bắt máy sau bao lâu thì tự hủy (ms)
export const RING_TIMEOUT_MS = 30000;
