import { HubConnectionState } from '@microsoft/signalr';
import i18n from '../i18n/index.js';

// Giữ kết nối SignalR dùng chung (tách riêng để callService và signalr.js không import vòng nhau)
let connection = null;

export const getConnection = () => connection;
export const setConnection = (conn) => {
  connection = conn;
};
export const isConnected = () => connection?.state === HubConnectionState.Connected;

// Gọi một method trên Hub; ném lỗi nếu chưa kết nối
export async function invoke(method, ...args) {
  if (!isConnected()) throw new Error(i18n.t('Chưa kết nối tới máy chủ realtime'));
  return connection.invoke(method, ...args);
}
