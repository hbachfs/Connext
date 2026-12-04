# Connext

> Nền tảng nhắn tin thời gian thực và cộng tác đa phương tiện trên nền web, lấy cảm hứng từ Zalo Web.
> Đồ án nhóm 11 thành viên, xây dựng 100% bằng C# / .NET.

**Connext** = *Connect* (kết nối) + *Next* (thế hệ kế tiếp). Người dùng nhắn tin, gọi thoại/video, gửi file và cộng tác nhóm ngay trên trình duyệt, không cần cài phần mềm.

## Tính năng

Đánh dấu `[x]` khi tính năng đã được merge vào `develop` và QA đã kiểm thử.

**Ưu tiên 1 (bắt buộc có khi bảo vệ)**
- [ ] Đăng ký, đăng nhập, OTP, JWT, hồ sơ cá nhân (FR-01, FR-02)
- [ ] Tìm người dùng, kết bạn, chặn (FR-03, FR-04)
- [ ] Chat 1-1 thời gian thực: Đã gửi/Đã nhận/Đã xem, đang nhập (FR-05)
- [ ] Chat nhóm, @mention (FR-06)
- [ ] Gửi file và ảnh HD, kho Ảnh/File/Link (FR-08, FR-09)

**Ưu tiên 2 (giữ trong phạm vi; nghiệm thu theo mức tối thiểu đã chốt)**
- [ ] Reply, reaction, thu hồi tin nhắn (FR-07)
- [ ] Gọi thoại/video 1-1 bằng WebRTC, chia sẻ màn hình (FR-10)
- [ ] Ghim tin nhắn, bình chọn, giao việc (FR-11, FR-12, FR-13)

## API danh bạ và hội thoại

Các API dưới đây yêu cầu JWT Bearer:

| Method | Endpoint | Mô tả |
|---|---|---|
| `POST` | `/api/contacts/request` | Gửi lời mời kết bạn theo số điện thoại |
| `GET` | `/api/contacts/requests` | Trả về `received` và `sent` cho các lời mời đang chờ |
| `POST` | `/api/contacts/respond` | Chấp nhận hoặc từ chối lời mời theo `requestId` |
| `DELETE` | `/api/contacts/friends/{userId}` | Hủy kết bạn |
| `POST` / `DELETE` | `/api/contacts/blocks/{userId}` | Chặn hoặc bỏ chặn; chặn sẽ xóa quan hệ bạn bè/lời mời hiện tại |
| `GET` | `/api/conversations` | Danh sách hội thoại, tin nhắn cuối và số tin chưa đọc |
| `POST` | `/api/conversations/groups` | Tạo nhóm; cần ít nhất 3 người tính cả người tạo; chặn người dùng vẫn được áp dụng |
| `POST` | `/api/conversations/direct/{userId}` | Mở chat riêng với người dùng; không cần kết bạn, nhưng không thể chat với người đã chặn |
| `POST` / `DELETE` | `/api/conversations/{id}/members` | Thêm/xóa thành viên nhóm; chỉ owner |
| `DELETE` | `/api/conversations/{id}` | Giải tán nhóm; chỉ owner |
| `PUT` | `/api/conversations/{id}` | Đổi tên nhóm; chỉ quản trị viên |
| `PUT` | `/api/conversations/{id}/avatar` | Cập nhật hoặc xóa ảnh đại diện nhóm; chỉ quản trị viên |
| `PUT` | `/api/conversations/{id}/members/{memberId}/role` | Đổi vai trò thành viên; chỉ quản trị viên |
| `POST` / `DELETE` | `/api/conversations/{id}/messages/{messageId}/pin` | Ghim hoặc bỏ ghim tin nhắn |
| `GET` | `/api/conversations/{id}/pins` | Danh sách tin nhắn đã ghim |
| `GET` | `/api/conversations/{id}/messages?pageSize=10&before={messageId}` | Lấy trang tin nhắn cũ hơn; `pageSize` từ 1 đến tối đa 50, response có `items`, `hasMore`, `nextCursor` |
| `POST` | `/api/conversations/{id}/read` | Cập nhật mốc đã đọc để tính số tin chưa đọc |

Kết nối thời gian thực dùng SignalR tại `/hubs/chat`, xác thực JWT qua
`access_token`. Hub hỗ trợ `JoinConversation`, `SendMessage`, `Typing`,
`AcknowledgeDelivered`, `GetIceServers` và signaling cuộc gọi; các sự kiện cập nhật nhóm gồm
`ConversationMemberAdded`, `ConversationMemberRemoved`,
`ConversationMemberRoleChanged`, `ConversationRenamed` và `GroupAvatarUpdated`.
API gửi tin nhắn chỉ nhận loại `Text`, `Image`, `File`; lịch sử cuộc gọi được
ghi dưới loại `Call`. Nội dung tối đa 4.000 ký tự.
Cuộc gọi 1-1 hỗ trợ `InviteCall`, `AnswerCall`, `SendSignal` (`offer`/`answer`),
`SendIceCandidate` và `EndCall`; cuộc gọi không được trả lời sau 30 giây sẽ phát
sự kiện nhỡ và ghi lịch sử cuộc gọi.

Nginx reverse proxy mẫu nằm tại `deploy/nginx/default.conf`. Cấu hình chuyển
`/hubs/chat` và các yêu cầu API tới `127.0.0.1:5232` (cổng HTTP trong profile
Development), bật WebSocket upgrade và tắt access log cho Hub để tránh ghi token
`access_token` trong URL. Khi triển khai, đổi upstream `connext_api` sang địa chỉ
và cổng mà Nginx có thể truy cập tới API.

Sau khi cấu hình SQL Server, áp dụng schema mới bằng:
`dotnet ef database update --project src/Connext.Data --startup-project src/Connext.Api`.

### Auth, CORS và file

- Đăng ký yêu cầu email, số điện thoại và tên; hệ thống sinh mật khẩu tạm,
  gửi qua email và giữ đăng nhập bằng số điện thoại.
- `POST /api/auth/forgot-password`, `POST /api/auth/verify-otp`,
  `POST /api/auth/reset-password` dùng OTP 6 số (hết hạn sau 10 phút, tối đa 5
  lần nhập sai, gửi lại sau 60 giây). Đăng nhập giới hạn 5 lần sai/phút theo số
  điện thoại đã chuẩn hóa và 5 yêu cầu/phút theo IP; gửi OTP và xác minh OTP
  cũng bị giới hạn 5 yêu cầu/phút theo IP. SMTP cần cấu hình `Smtp:Host`,
  `Smtp:Port`, `Smtp:Username`, `Smtp:Password`, `Smtp:From` và `Smtp:EnableSsl`
  qua User Secrets hoặc biến môi trường.
- `GET/PUT /api/users/me` đọc/cập nhật hồ sơ; `PUT /api/users/me/password` đổi
  mật khẩu có xác minh mật khẩu hiện tại; `POST /api/auth/logout` đặt trạng thái
  offline.
- CORS chỉ cho phép các origin khai báo trong `Cors:AllowedOrigins`, ví dụ
  `Cors__AllowedOrigins__0=https://localhost:5001`; danh sách mặc định rỗng.
- Khi chạy sau reverse proxy, chỉ cấu hình IP proxy đáng tin cậy trong
  `ForwardedHeaders:KnownProxies` để giới hạn đăng nhập/OTP theo IP client đúng
  mà không tin header chuyển tiếp từ nguồn không xác thực. Mặc định chỉ proxy
  loopback được tin cậy; ví dụ proxy cục bộ dùng
  `ForwardedHeaders__KnownProxies__0=127.0.0.1`.
- WebRTC không dùng máy chủ STUN/TURN viết cứng. Cấu hình danh sách qua
  `WebRtc:IceServers` (ví dụ biến môi trường
  `WebRtc__IceServers__0__Urls__0=stun:stun.example.com:3478` và
  `WebRtc__IceServers__1__Urls__0=turn:turn.example.com:3478`); đặt username và
  credential TURN trong User Secrets/secret store. Chỉ thành viên hội thoại mới
  gọi được `GetIceServers`.
- Số điện thoại Việt Nam được chuẩn hóa về E.164 (`+84...`) khi đăng ký, đăng
  nhập và tìm kiếm. Migration chuẩn hóa dữ liệu hiện có và dừng nếu phát hiện
  số trùng sau chuẩn hóa.
- Upload tại `POST /api/conversations/{id}/files`; ảnh tối đa 100 MB, video
  MP4 tối đa 1 GB, tài liệu tối đa 100 MB. Chỉ cho phép JPG/PNG/GIF/WebP,
  MP4/PDF/TXT/DOCX/XLSX/PPTX. MIME được xác định từ phần mở rộng và chữ ký
  nội dung; file được tải xuống dạng attachment qua API có kiểm tra thành viên.
  `GET /api/conversations/{id}/media?kind=Image|File|Link` trả kho media.
- MinIO cần `Minio:Endpoint`, `Minio:AccessKey`, `Minio:SecretKey`,
  `Minio:Bucket` và `Minio:UseSSL` qua User Secrets/biến môi trường. Bucket
  được tạo riêng tư tự động; không tạo public URL.
- Môi trường Development tự seed 6 tài khoản, quan hệ bạn bè/chặn, chat riêng,
  nhóm với 30 tin nhắn mỗi cuộc hội thoại và 2 tệp mẫu. Tất cả tài khoản demo
  dùng mật khẩu `Demo@123`; seed chạy lặp lại không tạo dữ liệu trùng. Tệp mẫu
  được tải lên MinIO, vì vậy cần cấu hình MinIO local trước khi chạy API.

Ví dụ thiết lập secrets cục bộ (thay bằng thông tin SMTP/MinIO của môi trường):

```powershell
dotnet user-secrets set "Cors:AllowedOrigins:0" "https://localhost:5001" --project src/Connext.Api
dotnet user-secrets set "Minio:AccessKey" "your-minio-user" --project src/Connext.Api
dotnet user-secrets set "Minio:SecretKey" "your-minio-password" --project src/Connext.Api
dotnet user-secrets set "Smtp:Host" "smtp.example.com" --project src/Connext.Api
dotnet user-secrets set "Smtp:From" "noreply@example.com" --project src/Connext.Api
dotnet user-secrets set "Smtp:Username" "your-smtp-user" --project src/Connext.Api
dotnet user-secrets set "Smtp:Password" "your-smtp-password" --project src/Connext.Api
```

## Công nghệ

| Tầng | Công nghệ |
|---|---|
| Frontend | ASP.NET Core MVC / Razor Pages, HTML/CSS/JavaScript, Bootstrap |
| Backend | ASP.NET Core Web API (.NET 10), Clean Architecture |
| Thời gian thực | ASP.NET Core SignalR (Hub phía server, JavaScript Client phía trình duyệt) |
| Gọi thoại/video | WebRTC (API JavaScript của trình duyệt) + SignalR Signaling |
| Cơ sở dữ liệu | SQL Server + Entity Framework Core (Code-First) |
| Cache | Redis |
| Lưu file | Cloudinary hoặc MinIO |
| Hạ tầng | Docker Compose, GitHub Actions, Nginx |

### 🗄️ Cấu hình Lưu trữ MinIO

Trong file cấu hình môi trường production (`docker-compose.prod.yml`), chúng ta sử dụng image `coollabsio/minio` thay vì image chính thức với các lý do kỹ thuật sau:
- **Tính tương thích và ổn định:** Được tinh chỉnh tối ưu cho các môi trường VPS tự quản lý (self-hosted), giúp container khởi động mượt mà, tránh các lỗi liên quan đến entrypoint hoặc healthcheck.
- **Đồng bộ hệ thống:** Hoạt động ổn định hơn khi kết hợp cùng Nginx reverse proxy và dịch vụ backend ASP.NET Core trong việc xử lý tệp tin tải lên dung lượng lớn.

## Cấu trúc nhánh

| Nhánh | Mục đích |
|---|---|
| `main` | Bản ổn định, dùng để demo và bảo vệ |
| `develop` | Nhánh tích hợp chung, mọi PR đều vào đây |
| `docs/pm-management`, `docs/ba-srs` | Tài liệu quản lý và đặc tả |
| `design/ux-wireframe`, `design/ui-design-system` | Thiết kế UX/UI |
| `feature/be1-*`, `feature/be2-*` | Backend |
| `feature/fe1-*`, `feature/fe2-*` | Frontend |
| `devops/infra-cicd` | Docker, CI/CD, triển khai |
| `qa/qa1-*`, `qa/qa2-*` | Kiểm thử |

Quy tắc làm việc chi tiết xem [CONTRIBUTING.md](CONTRIBUTING.md).

## Cấu trúc thư mục dự kiến

```
Connext/
├── docs/              # SRS, sơ đồ UML, báo cáo
├── design/            # Link Figma, ảnh xuất thiết kế
├── src/
│   ├── Connext.Shared/    # DTO, Enum, Validation dùng chung
│   ├── Connext.Api/       # ASP.NET Core Web API + SignalR Hubs
│   └── Connext.Data/      # EF Core, Migrations
├── Connext.Web/       # Giao diện: HTML, CSS, JavaScript, Nginx (ở thư mục gốc, không nằm trong src/)
├── tests/             # Unit test, Postman Collection, Test Case
├── docker-compose.yml
└── .github/workflows/ # CI/CD
```

## Quyết định kiến trúc backend

- Backend chính thức là **`src/Connext.Api`** (ASP.NET Core Web API và SignalR), cùng `Connext.Data` và `Connext.Shared`, theo Clean Architecture.
- Trước đây có hai backend trùng nhau (một trong `src/`, một ở thư mục gốc nhánh `feature/fe1-chat-webrtc`, mỗi bên có `AuthController`, `User`, `AppDbContext` riêng). Code chat, hồ sơ và OTP đã được chuyển vào `src/`; không còn backend nào nằm ngoài `src/`.
- Cấu hình JWT dùng một tên duy nhất là `JwtSettings:SecretKey` (không dùng `Jwt:Key`).
- Nhánh `feature/be*` chứa backend, nhánh `feature/fe*` chỉ chứa frontend. Không để code backend ở nhánh frontend.
- Mọi code backend mới đưa vào `src/` bằng PR vào `develop`.

## Chạy dự án

Yêu cầu: Git, Docker Desktop (hoặc Docker Engine + Compose v2), .NET SDK 10.

### Cấu hình cục bộ

Không lưu khóa JWT hoặc chuỗi kết nối trong `appsettings.json`. Trong môi trường
Development, API đọc các giá trị này từ .NET User Secrets:

```powershell
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=localhost;Database=ConnextDb;Trusted_Connection=True;TrustServerCertificate=True;" --project src/Connext.Api

$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 64
$rng.GetBytes($bytes)
$jwtKey = [Convert]::ToBase64String($bytes)
$rng.Dispose()
dotnet user-secrets set "JwtSettings:SecretKey" $jwtKey --project src/Connext.Api
Remove-Variable jwtKey, bytes
```

Thay chuỗi kết nối bằng thông tin phù hợp với SQL Server của bạn. Trên môi trường
khác, cấu hình các biến `ConnectionStrings__DefaultConnection` và
`JwtSettings__SecretKey`; không commit giá trị bí mật vào repository.

```bash
git clone https://github.com/hbachfs/Connext.git
cd Connext
git checkout develop

# Dựng hạ tầng dev: SQL Server, Redis, MinIO
cp .env.example .env        # rồi mở .env đổi mật khẩu
docker compose up -d
docker compose ps           # chờ các service ở trạng thái "healthy"
```

| Dịch vụ | Địa chỉ cục bộ |
|---|---|
| SQL Server | `localhost:1433` (user `sa`, mật khẩu trong `.env`) |
| Redis | `localhost:6379` (mật khẩu trong `.env`) |
| MinIO API / Console | `localhost:9000` / `http://localhost:9001` |

Tắt hạ tầng: `docker compose down` (giữ dữ liệu) hoặc `docker compose down -v` (xóa cả dữ liệu).

### Chạy trọn bộ hệ thống với Docker (Cập nhật mới)

Khởi động tất cả các dịch vụ (SQL Server, Redis, MinIO, API, Web, Nginx) chỉ với 1 lệnh:

```bash
# 1. Tạo file cấu hình từ file mẫu
cp .env.example .env

# 2. Khởi động hệ thống
docker compose up -d --build
```
### Quay lại tag trước khi deploy lỗi (Rollback)

Nếu bản deploy mới gặp sự cố trên VPS, có thể đưa môi trường về tag ổn định trước đó (ví dụ `v0.9-rc1`) như sau:

1. **Qua GitHub Actions (khuyến nghị):** Đẩy lại tag ổn định trước đó lên `origin` (hoặc cập nhật tag trỏ về commit ổn định rồi push tag `v*`) để kích hoạt workflow deploy:
  ```bash
  git checkout <commit_hoac_tag_on_dinh_truoc>
  git tag -f v0.9-rc1
  git push origin -f v0.9-rc1
  ```
   
2. Trực tiếp trên VPS (khi cần xử lý khẩn cấp): Vào thư mục dự án, checkout đúng tag ổn định và dựng lại container mà không dùng down -v để giữ nguyên dữ liệu:

```Bash
cd "$HOME/Connext"
git fetch --all --tags --force
git checkout --force <tag_on_dinh>
docker compose -f docker-compose.yml -f docker-compose.prod.yml down
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```
Workflow `.github/workflows/ci.yml` chạy trên mọi PR vào `develop` và `main`: build, test .NET 10 và kiểm tra `docker-compose.yml`. PR cần CI xanh trước khi merge.

## Lộ trình 4 tuần

| Tuần | Trọng tâm |
|---|---|
| 1 | Chốt phạm vi và SRS rút gọn, thiết kế UI các màn hình chính, dựng khung Solution, Docker, CI, Database |
| 2 | Auth, danh bạ, chat 1-1 thời gian thực |
| 3 | Chat nhóm, gửi file/ảnh HD, kho media, bắt đầu các tính năng ưu tiên 2 |
| 4 | Ổn định, kiểm thử hồi quy, triển khai, hoàn thiện báo cáo và tập demo |

## Tài liệu

- Đặc tả SRS: [`docs/SRS.md`](docs/SRS.md); tiêu chí nghiệm thu và quy tắc nghiệp vụ: [`docs/acceptance-criteria.md`](docs/acceptance-criteria.md)
- Bản demo: https://connext-app.eastasia.cloudapp.azure.com
- Thiết kế Figma: [Connext trên Figma](https://www.figma.com/design/j4eyVglgmtoZCfuh5eVrgx/Wed-chat?node-id=0-1&t=oh8jXfJQcKk50pXs-1) (dev dùng Dev Mode để xem kích thước, màu, font và export assets)
- Bảng công việc: _(dán link GitHub Projects)_
- Tài liệu API (Swagger): _(cập nhật khi có server)_

## Thành viên

| Vai trò | Họ tên | Nhánh phụ trách |
|---|---|---|
| Project Manager | _(Bách)_ | `docs/pm-management` |
| Business Analyst | _(Dương)_ | `docs/ba-srs` |
| UX Designer | _(Thuận)_ | `design/ux-wireframe` |
| UI Designer | _(Thái)_ | `design/ui-design-system` |
| Backend 1 | _(Thông)_ | `feature/be1-core-realtime` |
| Backend 2 | _(Thái)_ | `feature/be2-auth-contacts-groups-storage` |
| Frontend 1 | _(Trung)_ | `feature/fe1-chat-webrtc` |
| Frontend 2 | _(Linh)_ | `feature/fe2-auth-contacts-groups-media` |
| DevOps | _(Bảo)_ | `devops/infra-cicd` |
| QA/QC 1 | _(Tùng)_ | `qa/qa1-business-ui-testing` |
| QA/QC 2 | _(Chiến)_ | `qa/qa2-api-realtime-perf` |

## Đóng góp

Đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước khi tạo Pull Request đầu tiên.

## Dữ liệu demo và migration khi khởi động

- **Migration:** chạy tự động ở môi trường Development. Ở server, đặt `DATABASE_AUTO_MIGRATE=true` trong `.env` (hoặc `PROD_ENV_FILE`) để API tự chạy migration khi khởi động. Nên sao lưu DB trước.
- **Dữ liệu demo:** mặc định tắt. Đặt `SEED_ENABLED=true` để tạo 6 tài khoản mẫu (mật khẩu `Demo@123`), 1 hội thoại riêng, 1 nhóm và tin nhắn mẫu. Chạy lặp không tạo trùng. Chỉ bật cho máy dev hoặc server demo, tắt sau khi demo xong.
