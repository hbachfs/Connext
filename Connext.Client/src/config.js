// Chưa có token thì các trang trong app sẽ bị đẩy về /login.
// Chỉ tạm đặt false khi muốn xem giao diện mà không đăng nhập; không deploy bản false.
export const REQUIRE_AUTH = true;

// Địa chỉ API. Có VITE_API_URL thì dùng; không có thì:
// - lúc chạy thử (npm run dev): gọi BE ở máy mình, localhost:5232
// - bản build lên server: gọi /api cùng tên miền, Nginx chuyển tiếp /api và /hubs sang BE
export const API_BASE_URL =
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5232/api' : '/api');

export const ENABLE_IMAGE_COMPRESSION = true;

// Gọi mà không ai bắt máy sau bao lâu thì tự hủy (ms)
export const RING_TIMEOUT_MS = 30000;
