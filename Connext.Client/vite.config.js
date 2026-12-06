import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Mở cho máy khác cùng mạng LAN truy cập qua http://<IP máy này>:5173
    host: true,
    // Chuyển /api và /hubs (SignalR, cần WebSocket) sang BE đang chạy trên máy này,
    // để máy khác chỉ cần vào một địa chỉ và không vướng CORS
    proxy: {
      '/api': { target: 'http://localhost:5232', changeOrigin: true },
      '/hubs': { target: 'http://localhost:5232', changeOrigin: true, ws: true },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    clearMocks: true,
    restoreMocks: true,
    environmentOptions: {
      jsdom: { pretendToBeVisual: true },
    },
  },
});
