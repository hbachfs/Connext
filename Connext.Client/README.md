# Connext Web

Ứng dụng chat realtime xây dựng bằng Vite, React 19 và JavaScript. Frontend dùng REST API qua Axios, SignalR cho realtime và WebRTC cho cuộc gọi 1-1.

## Chạy dự án

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Mặc định API là `http://localhost:5232/api`; cập nhật `VITE_API_URL` trong `.env` nếu backend chạy ở địa chỉ khác. Hub hiện được nối tại `<API origin>/hubs/chat`. Chỉ mở ứng dụng ra môi trường thật sau khi bật xác thực trong `src/config.js` (`REQUIRE_AUTH = true`).

Các lệnh hiện có:

| Lệnh                   | Tác dụng                               |
| ---------------------- | -------------------------------------- |
| `npm run dev`          | Chạy Vite                              |
| `npm run build`        | Build production                       |
| `npm run preview`      | Xem thử bản build                      |
| `npm run lint`         | Kiểm tra ESLint                        |
| `npm test`             | Chạy Vitest một lần                    |
| `npm run test:watch`   | Chạy Vitest ở chế độ theo dõi          |
| `npm run format:check` | Kiểm tra định dạng Prettier            |
| `npm run format`       | Định dạng source, cấu hình và tài liệu |

## Cấu trúc

```text
src/
  api/        Axios client, REST API, mapper và kiểm tra response DTO
  services/   SignalR, WebRTC, thông báo trình duyệt
  store/      Zustand: auth, chat, bạn bè, UI, cuộc gọi
  pages/      Login, Register, ResetPassword, Chat, Contacts, Profile
  components/ layout/, chat/, modals/, common/
  __tests__/  Vitest + Testing Library: luồng auth, chat, bạn bè, cuộc gọi
  test/       Cấu hình môi trường kiểm thử dùng chung
  i18n/       Cấu hình và locale tiếng Việt/tiếng Anh
  styles/     design system, theme và responsive CSS
```

Mọi lời gọi REST nằm trong `src/api`; mọi lời gọi Hub nằm trong `src/services`. Các thành phần giao diện gọi qua store hoặc service, không tự gọi Axios/SignalR.

Đăng nhập mặc định chỉ lưu phiên trong tab hiện tại (`sessionStorage`); bật **Ghi nhớ tôi** mới lưu lâu dài (`localStorage`). Vì backend chưa có refresh-token endpoint, lỗi `401` từ API được xử lý bằng cách kết thúc phiên, đóng kết nối realtime/cuộc gọi và đưa người dùng về màn hình đăng nhập.

Thông báo tin nhắn và cuộc gọi nhỡ dùng Notification API khi đã bật thông báo, được cấp quyền trình duyệt và tab không có focus; nhấn thông báo sẽ mở hội thoại. Modal cuộc gọi giữ focus, hỗ trợ Tab/Escape; Escape từ chối cuộc gọi đến hoặc kết thúc cuộc gọi đang diễn ra.

## Ngôn ngữ

Giao diện hỗ trợ tiếng Việt và tiếng Anh. Dùng nút `EN`/`VI` trên màn hình đăng nhập hoặc thanh điều hướng, hoặc chọn ngôn ngữ trong **Hồ sơ → Ngôn ngữ**. Lựa chọn được lưu trong `localStorage` (`connext-language`); lần đầu mở ứng dụng sẽ theo ngôn ngữ trình duyệt, mặc định tiếng Việt. Bản dịch nằm trong `src/i18n/locales/vi.json` và `src/i18n/locales/en.json`; khi thêm chuỗi giao diện mới, thêm khóa tiếng Anh tương ứng và giữ nguyên thông báo lỗi động trả về từ backend.

## Thư viện giao diện bổ sung

| Thư viện                      | Phiên bản | Mục đích                                                                                                       |
| ----------------------------- | --------- | -------------------------------------------------------------------------------------------------------------- |
| `date-fns`                    | `4.1.0`   | Định dạng ngày/giờ bằng locale tiếng Việt hoặc tiếng Anh.                                                      |
| `sonner`                      | `2.0.7`   | Toast có hỗ trợ theme/accessibility; `src/store/uiStore.js` giữ nguyên API `toast.success/error/info/warning`. |
| `linkify-react` + `linkifyjs` | `4.3.2`   | Phát hiện URL và render thành liên kết React an toàn, không dùng HTML nội suy.                                 |
| `react-dropzone`              | `14.3.8`  | Quản lý kéo-thả, chọn nhiều tệp và từ chối tệp không đúng loại.                                                |
| `react-pdf`                   | `11.x`    | Hiển thị PDF phía client; worker PDF được Vite đóng gói cùng ứng dụng.                                         |
| `video.js`                    | `8.x`     | Phát video responsive với tốc độ phát tùy chọn.                                                                |
| `react-photo-view`            | `1.x`     | Xem ảnh dạng lightbox, hỗ trợ zoom và điều hướng.                                                              |
| `lucide-react`                | `1.x`     | Bộ biểu tượng React tree-shakable dùng cho giao diện media.                                                    |
| `pretty-bytes`                | `7.x`     | Định dạng dung lượng tệp; dự án bật ESM qua `"type": "module"`.                                                 |
| `browser-image-compression`   | `2.0.2`   | Nén JPG/PNG/WebP trong Web Worker; worker được đóng gói nội bộ, GIF không nén.                                 |
| `yet-another-react-lightbox`  | `3.25.0`  | Lightbox có điều hướng, cảm ứng, zoom và tải ảnh; chỉ tải chunk khi mở ảnh.                                    |
| `emoji-picker-react`          | `5.1.4`   | Emoji picker hỗ trợ React 19, bàn phím, giao diện sáng/tối và bộ dữ liệu dịch vi/en; lazy-load khi mở.         |
| `react-virtuoso`              | `4.14.0`  | Chỉ render vùng tin nhắn đang hiển thị và giữ vị trí cuộn khi thêm tin cũ vào đầu danh sách.                   |

Ảnh JPG/PNG/WebP được nén tối đa 2 MB và chiều rộng/cao tối đa 1920 px trước upload; có thể tắt bằng `ENABLE_IMAGE_COMPRESSION` trong `src/config.js`. Ảnh GIF giữ nguyên để bảo toàn chuyển động. Hạn mức upload là ảnh ≤15 MB và video/tài liệu ≤100 MB. Backend chưa chốt `mediaId` trong `SendMessageDto`, nên upload tệp thành công vẫn không được hiển thị như tin nhắn đã gửi.

Danh sách tin nhắn dùng `react-virtuoso` và theo dõi prepend mà không đổi hợp đồng API. API hiện chưa có cursor/`before`, nên store chỉ tải một trang được backend hỗ trợ; ảo hóa sẽ có ích khi dữ liệu nhiều hơn được cung cấp.

`@emoji-mart/react` không được cài vì phiên bản `1.1.1` hiện khai báo peer React chỉ đến 18. Picker dùng `emoji-picker-react@5.1.4` (peer `react >=16.8`); locale emoji được tải riêng theo ngôn ngữ đang chọn.

### Demo media

Chạy `npm run dev`, sau đó mở `http://localhost:5173/media-demo`. Trang demo có PDF, video và sáu ảnh mẫu; có thể tải tệp PDF/ảnh/video của bạn để thay nội dung mẫu. Các đường dẫn mẫu được tải từ máy chủ công khai nên cần kết nối Internet.

PDF dùng worker `pdfjs-dist/build/pdf.worker.min.mjs` do Vite đóng gói; giữ các CSS Annotation/Text Layer của `react-pdf`. Nếu worker không tải, kiểm tra lỗi Network và phiên bản `react-pdf`/`pdfjs-dist`. Nếu PDF mất lớp chú thích hoặc text, xác nhận hai CSS này được import trong `PdfViewer.jsx`.

Trang demo là component client-only; nếu chuyển sang Next.js, đặt `'use client'` cho trang/component chứa các thư viện trình duyệt. `FileUploader` và `MediaDemo` thu hồi các Blob URL khi thay đổi hoặc unmount; không lưu URL cũ sau khi đã thay danh sách tệp. Trình duyệt phải hỗ trợ định dạng video được chọn; máy chủ mẫu cũng có thể giới hạn truy cập hoặc ngừng cung cấp.

## REST API đã nối

Các đường dẫn dưới đây theo Swagger `Connext.Api v1.0`. Response DTO chưa được Swagger mô tả đầy đủ; mapper kiểm tra cấu trúc cần thiết và báo lỗi nếu dữ liệu không đúng.

| Nhóm       | Endpoint chính                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth       | `POST /Auth/register`, `/Auth/login`, `/Auth/logout`; `/auth/forgot-password`, `/auth/verify-otp`, `/auth/reset-password`                                                                        |
| Người dùng | `GET /users/me`, `PUT /users/me`, `PUT /users/me/password`                                                                                                                                       |
| Danh bạ    | `GET /Contacts/search`, `/Contacts/friends`, `/Contacts/requests`; `POST /Contacts/request`, `/Contacts/respond`; `DELETE /Contacts/friends/{friendId}`; `POST/DELETE /Contacts/blocks/{userId}` |
| Hội thoại  | `GET /Conversations`, `POST /Conversations/groups`, `POST /Conversations/direct/{friendId}`                                                                                                      |
| Nhóm       | `POST /Conversations/{id}/members`, `DELETE .../members/{memberId}`, `POST .../leave`, `PUT /Conversations/{id}`, `PUT .../avatar`, `PUT .../members/{memberId}/role`                            |
| Tin nhắn   | `GET /Conversations/{id}/messages?pageSize=50`, `DELETE .../messages/{messageId}`, reaction, pin tin nhắn và `POST .../read`                                                                     |
| Media/Poll | Upload `/Conversations/{id}/files`, lấy `/media`, `/files/{fileId}`, tạo poll và vote theo Swagger                                                                                               |

`GET .../messages` hiện không có cursor trong hợp đồng, nên client chỉ tải được trang backend cung cấp. API upload file có thật, nhưng DTO gửi tin chưa có `mediaId`, nên file upload không được giả vờ là đã gửi thành tin nhắn.

## SignalR và cuộc gọi

Tên Hub và sự kiện/method dưới đây đã được đối chiếu với `ChatHub.cs` và `ChatNotifier.cs`. Cấu hình client nằm trong `src/services/hubEvents.js`.

| Method đang cấu hình             | Tham số client hiện truyền                                              |
| -------------------------------- | ----------------------------------------------------------------------- |
| `JoinConversation`               | `conversationId`                                                        |
| `SendMessage`                    | `{ conversationId, content, type, replyToMessageId, mentionedUserIds }` |
| `Typing`                         | `conversationId, isTyping`                                              |
| `AcknowledgeDelivered`           | `messageId`                                                             |
| `RecallMessage`                  | `conversationId, messageId`                                             |
| `AddReaction` / `RemoveReaction` | `conversationId, messageId, reactionName`                               |
| `InviteCall`                     | `conversationId, recipientId`                                           |
| `AnswerCall`                     | `conversationId, recipientId, accepted`                                 |
| `SendSignal`                     | `conversationId, recipientId, type, payload`                            |
| `SendIceCandidate`               | `conversationId, recipientId, candidate`                                |
| `EndCall`                        | `conversationId, recipientId`                                           |
| `GetIceServers`                  | `conversationId`                                                        |

Các event hiện được lắng nghe gồm `ReceiveMessage`, `MessageMentioned`, `Typing`, `MessageDelivered`, `MessageRecalled`, `OnlineChanged`, reaction/poll/group events và `CallIncoming`, `CallAnswered`, `CallBusy`, `CallNoAnswer`, `CallEnded`, `offer`, `answer`, `IceCandidate`. Các message events hiện nhận một tham số message; DTO chưa có `conversationId`, nên frontend bỏ qua message không định tuyến được thay vì đoán hội thoại. Poll có thể được định tuyến bằng `poll.conversationId`.

WebRTC hỗ trợ gọi thoại/video 1-1, chuông cuộc gọi đến, chọn camera/micro/loa, chia sẻ màn hình trong cuộc gọi video và chỉ báo chất lượng kết nối. Gọi nhóm đang bị vô hiệu hóa. Micro/camera cần quyền trình duyệt và HTTPS hoặc localhost; chất lượng cuộc gọi giữa các mạng có thể cần TURN server. Backend đã ghi lịch sử cuộc gọi và phát `ReceiveMessage` với `type: "Call"`; frontend hiển thị `content` nguyên văn.

Thông báo trình duyệt bật trong menu **Tài khoản** sau khi cấp quyền; trình duyệt/hệ điều hành quyết định âm thanh thông báo. Số tin chưa đọc được đưa lên tiêu đề tab. Khi SignalR hoặc mạng mất kết nối, ứng dụng hiện banner và nút thử kết nối lại.

## Hợp đồng còn thiếu

- Danh sách P0/P1/P2 gồm endpoint/method đề xuất, body, response mẫu và màn hình sử dụng nằm trong [docs/BACKEND_TODO.md](./docs/BACKEND_TODO.md).
- Backend đã xác nhận lời mời gửi nằm trong field `sent` của `GET /api/Contacts/requests`; chỉ endpoint thu hồi còn thiếu.
- `GET /api/Conversations/{id}/members` chưa có; frontend giữ `getMembers()` dưới dạng TODO(API), không giả định quyền admin khi thiếu dữ liệu.

Các chức năng không có trong hợp đồng được giữ dưới dạng `TODO(API)`/`TODO(HUB)` và trả lỗi rõ ràng; không tự đoán endpoint để báo thành công.

## Kiểm tra

Chạy các kiểm tra trước khi gửi thay đổi:

```powershell
npm run build
npm run lint
npm test
npm run format:check
```

Test dùng Vitest, jsdom và Testing Library; hiện bao phủ validation/form đăng nhập (gồm ghi nhớ phiên và điều hướng), lọc hội thoại, nhận tin và giới hạn trang theo hợp đồng backend, tìm bạn/chấp nhận lời mời, cùng khởi tạo cuộc gọi với `RTCPeerConnection` và thiết bị media giả lập. Backend chưa hỗ trợ cursor phân trang tin nhắn nên test xác nhận client chỉ tải trang hiện có, không giả lập các trang tiếp theo.
