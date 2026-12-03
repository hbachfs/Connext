# Connext - Documentation

Thư mục chứa tài liệu đặc tả yêu cầu phần mềm (SRS), sơ đồ kiến trúc, UML và báo cáo đồ án.
## Chat realtime (SignalR)

### Yêu cầu
- Bật `MapHub<ChatHub>("/hubs/chat")` trong `Program.cs`
- Cho phép token JWT qua query string cho kết nối WebSocket

### Backend (`Program.cs`)

```csharp
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        // ... TokenValidationParameters ...

        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;

                if (!string.IsNullOrEmpty(accessToken) &&
                    path.StartsWithSegments("/hubs/chat"))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddSignalR();

// ...
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapHub<ChatHub>("/hubs/chat");
```

### Frontend (`wwwroot/js/common.js`)

```javascript
const chatConnection = new signalR.HubConnectionBuilder()
    .withUrl("/hubs/chat", {
        accessTokenFactory: () => localStorage.getItem("jwt")
    })
    .withAutomaticReconnect()
    .build();

chatConnection.on("ReceiveMessage", (user, message) => {
    console.log(`${user}: ${message}`);
});

chatConnection.start();
```

### Lưu ý
- `UseAuthentication()` phải đứng trước `UseAuthorization()` và `MapHub`.
- Chỉ nhận token từ query string ở path `/hubs/chat`, và nên dùng HTTPS.

## Dữ liệu mẫu (seed)

Seed tự chạy khi khởi động ở `ASPNETCORE_ENVIRONMENT=Development`, hoặc khi đặt `Seed__Enabled=true` (server demo).
Chạy lặp lại không tạo trùng. **Không bật ở production.**

Mật khẩu chung: `Demo@123`

| Email | Điện thoại | Ghi chú |
|---|---|---|
| an@demo.local | 0900000001 | Có 3 bạn, 1 lời mời chờ (từ em), đã chặn phuc, admin "Nhóm Demo" |
| binh@demo.local | 0900000002 | Bạn của an, chat 1-1 với an, trong "Nhóm Demo" |
| chi@demo.local | 0900000003 | Bạn của an và binh, trong "Nhóm Demo" |
| dung@demo.local | 0900000004 | Bạn của an, chưa có hội thoại |
| em@demo.local | 0900000005 | Đã gửi lời mời cho an (đang chờ) |
| phuc@demo.local | 0900000006 | Bị an chặn |

Hội thoại an↔binh có 26 tin (đủ để thử phân trang 10 tin), 1 ảnh, 1 file, 1 reply, 1 reaction, 1 tin ghim.

**Seed lại từ đầu:** xóa database rồi chạy lại.
```powershell
dotnet ef database drop -f -p src/Connext.Data -s src/Connext.Api
dotnet run --project src/Connext.Api
```
Chỉ bổ sung phần thiếu (không xóa gì): chạy lại app, seed bỏ qua phần đã có.

# Ghi chú: bỏ quy tắc "phải là bạn bè"

**Trạng thái:** Đã bỏ theo yêu cầu của thầy (đề bài).

## Thay đổi
- Tạo chat 1-1 (`CreateDirectAsync`) không còn yêu cầu hai người là bạn bè.
- Tạo nhóm (`POST /api/conversations/groups`) và thêm thành viên
  (`POST /api/conversations/groups/{id}/members`) không còn yêu cầu quan hệ bạn bè.
- Gửi tin nhắn 1-1 qua `ChatHub.SendMessage` không còn kiểm tra bạn bè.

## Giữ nguyên
- **Chặn người dùng (UserBlock):** nếu một trong hai bên đã chặn bên kia, vẫn không thể
  tạo chat 1-1, nhắn tin, hoặc thêm vào nhóm (kiểm tra 2 chiều).
- Trạng thái online vẫn chỉ phát cho bạn bè.
- Chức năng kết bạn (gửi/chấp nhận lời mời, danh sách bạn bè) vẫn tồn tại,
  chỉ không còn là điều kiện để nhắn tin hoặc vào nhóm.

## Lý do
Quy tắc kết bạn trước đây do nhóm tự thêm, không có trong đề của thầy.

## GET /api/conversations/{id}/messages

Lấy tin nhắn theo trang bằng cursor, từ **mới đến cũ**. Dùng cho cuộn vô hạn.

| Tham số | Kiểu | Mặc định | Mô tả |
|---|---|---|---|
| `id` (path) | guid | | Id hội thoại. Người gọi phải là thành viên (không thì 404). |
| `before` (query) | long, tùy chọn | bỏ trống | Id tin cũ nhất FE đang có. Bỏ trống = lấy trang mới nhất. |
| `limit` (query) | int | 30 | Số tin mỗi trang, tối thiểu 1, tối đa 100 (vượt thì bị cắt về 100). |

**Phản hồi 200**

```json
{
  "data": {
    "items": [ { "id": 250, "...": "..." }, { "id": 249, "...": "..." } ],
    "nextCursor": 201,
    "hasMore": true
  }
}
```

- `items`: sắp xếp theo `id` giảm dần (mới → cũ), ổn định, không trùng giữa các trang.
- `nextCursor`: `id` của tin cuối trang (cũ nhất). Truyền lại làm `before` cho lần gọi kế tiếp. `null` nếu trang rỗng.
- `hasMore`: `true` nếu còn tin cũ hơn. Khi `false` thì dừng tải.
- Tin trước mốc người dùng đã xóa hội thoại (`ClearedAt`) không bao giờ được trả về.

**Cách FE cuộn vô hạn**

1. Mở hội thoại: gọi không có `before`.
2. Người dùng cuộn lên gần đầu danh sách và `hasMore == true`: gọi `?before={nextCursor}`, nối kết quả vào **đầu** danh sách.
3. Tin mới thời gian thực vẫn đến qua SignalR `ReceiveMessage`, không dùng endpoint này.
4. Khi `hasMore == false`: ngừng gọi, hiển thị "đã hết tin nhắn".