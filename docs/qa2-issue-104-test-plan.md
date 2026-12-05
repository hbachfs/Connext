# QA2 - Test Plan cho Issue #104

## 1. Mục tiêu

Kiểm thử tự động các API mới của Connext theo
yêu cầu 2, 3, 4, 5, 15, 16 và 17 của giảng viên.

Mỗi yêu cầu có ít nhất một ca thành công
và một ca kiểm tra lỗi.

## 2. Phạm vi kiểm thử

- Chính sách mật khẩu dùng chung.
- Đăng ký bằng email và sinh mật khẩu ngẫu nhiên.
- Bắt buộc đổi mật khẩu lần đầu.
- Danh sách người dùng, phân trang và tìm kiếm.
- Tạo chat riêng và thêm thành viên nhóm khi chưa kết bạn (#95).
- Quyền owner xóa thành viên nhóm.
- Quyền owner thêm thành viên nhóm.
- Quyền owner giải tán nhóm.
- Kiểm thử hồi quy các chức năng bị ảnh hưởng.
- Mở rộng bộ Postman và API Smoke Testing CI.

## 3. Các Issue phụ thuộc

| Issue | Nội dung |
| --- | --- |
| #91 | Chính sách mật khẩu |
| #92 | Đăng ký bằng email |
| #93 | Đổi mật khẩu lần đầu |
| #94 | Danh sách người dùng |
| #95 | Bỏ điều kiện kết bạn |
| #96 | Quyền owner và giải tán nhóm |

## 4. Môi trường và công cụ

- Visual Studio Code.
- Postman.
- Postman CLI.
- ASP.NET Core 10.
- SQL Server LocalDB.
- Git và GitHub.
- GitHub Actions.
- Database kiểm thử riêng.
- Tài khoản và email dành riêng cho kiểm thử.

## 5. Danh sách test case dự kiến

Các mục 5.1–5.4 được kiểm thử trên nhánh `develop` tại commit `ecadedc`, đã tích hợp [PR #110](https://github.com/hbachfs/Connext/pull/110). Các bảng dưới đây mô tả kết quả mong đợi. Xem [báo cáo BE1](qa2-issue-104-be1-results.md) để đối chiếu kết quả thực tế.

Các mục 5.5–5.8 đã đối chiếu với mã nguồn `develop` tại commit `2079bd9` (PR #116 và #118). Các ca được triển khai trong [collection BE2](../tests/qa2-smoke/qa2-be2.postman_collection.json).

### 5.1. Chính sách mật khẩu - Yêu cầu 2

| Test ID | Nội dung | Kết quả mong đợi |
| --- | --- | --- |
| TC_PWD_01 | Mật khẩu hợp lệ đúng 8 ký tự, đủ bốn nhóm ký tự | HTTP 204 |
| TC_PWD_02 | Mật khẩu 7 ký tự, vẫn đủ bốn nhóm ký tự | HTTP 400 do mật khẩu quá ngắn |
| TC_PWD_03 | Mật khẩu từ 8 ký tự, đủ các điều kiện còn lại nhưng thiếu chữ hoa | HTTP 400 do vi phạm chính sách mật khẩu |
| TC_PWD_04 | Mật khẩu từ 8 ký tự, đủ các điều kiện còn lại nhưng thiếu chữ thường | HTTP 400 do vi phạm chính sách mật khẩu |
| TC_PWD_05 | Mật khẩu từ 8 ký tự, đủ các điều kiện còn lại nhưng thiếu chữ số | HTTP 400 do vi phạm chính sách mật khẩu |
| TC_PWD_06 | Mật khẩu từ 8 ký tự, đủ các điều kiện còn lại nhưng thiếu ký tự đặc biệt | HTTP 400. Có thể thử thêm chuỗi chỉ có dấu cách ở vị trí ký tự đặc biệt. |

Chạy cùng bộ dữ liệu cho cả hai luồng để kiểm tra tính nhất quán. `POST /api/auth/reset-password` nhận `token` và `newPassword`. `PUT /api/users/me/password` nhận JWT hợp lệ, `currentPassword` và `newPassword`. Dùng reset token còn hiệu lực hoặc mật khẩu hiện tại đúng để kết quả lỗi phản ánh chính sách mật khẩu. Chuẩn bị tài khoản hoặc trạng thái phù hợp cho mỗi lần đổi thành công.

### 5.2. Đăng ký bằng email - Yêu cầu 3

| Test ID | Nội dung | Kết quả mong đợi |
| --- | --- | --- |
| TC_REG_01 | Đăng ký bằng email, số điện thoại và tên hiển thị hợp lệ với SMTP kiểm thử | HTTP 200, phản hồi có `phoneNumber`, `initialPasswordSentByEmail: true` và `message` |
| TC_REG_02 | Dùng email đã đăng ký và một số điện thoại mới hợp lệ | HTTP 400, thông báo email đã được đăng ký |
| TC_REG_03 | Dùng email sai định dạng, các trường còn lại hợp lệ | HTTP 400 do validation email |
| TC_REG_04 | Nhận mật khẩu tạm qua hộp thư kiểm thử, sau đó đăng nhập bằng số điện thoại và mật khẩu tạm | Mật khẩu tạm đạt chính sách. Đăng nhập trả HTTP 200 và `mustChangePassword: true`. |

`POST /api/auth/register` nhận `email`, `phoneNumber` và `displayName`. Kiểm tra phản hồi đăng ký không chứa mật khẩu tạm hoặc JWT. `POST /api/auth/login` nhận `phoneNumber` và `password`.

`TC_REG_04` cần hộp thư SMTP kiểm thử. Nếu hộp thư chưa sẵn sàng, ghi ca này là chưa chạy và nêu nguyên nhân. PR có nhánh Development trả `initialPasswordSentByEmail: false` khi chưa cấu hình SMTP. Nhánh đó không xác nhận được việc gửi email.

### 5.3. Đổi mật khẩu lần đầu - Yêu cầu 4

| Test ID | Nội dung | Kết quả mong đợi |
| --- | --- | --- |
| TC_FIRST_01 | Đăng nhập bằng số điện thoại và mật khẩu tạm của tài khoản mới | HTTP 200, có `token` và `mustChangePassword: true` |
| TC_FIRST_02 | Dùng JWT của tài khoản chưa đổi mật khẩu để gọi `GET /api/users` | HTTP 403 và `code: password_change_required` |
| TC_FIRST_03 | Gọi API đổi mật khẩu với mật khẩu hiện tại đúng và mật khẩu mới vi phạm chính sách | HTTP 400. Gọi lại `GET /api/users` với JWT đó vẫn trả HTTP 403. |
| TC_FIRST_04 | Gọi API đổi mật khẩu với mật khẩu hiện tại đúng và mật khẩu mới hợp lệ | HTTP 204. Đăng nhập bằng mật khẩu mới trả HTTP 200 và `mustChangePassword: false`. |
| TC_FIRST_05 | Gọi lại `GET /api/users` bằng JWT đã nhận trước khi đổi mật khẩu thành công | HTTP 200 |

### 5.4. Danh sách người dùng - Yêu cầu 5

| Test ID | Nội dung | Kết quả mong đợi |
| --- | --- | --- |
| TC_USERS_01 | Gọi danh sách bằng JWT hợp lệ của tài khoản đã đổi mật khẩu hoặc tài khoản kiểm thử cũ | HTTP 200. Phản hồi có `items`, `page: 1`, `pageSize: 20` và `totalCount`. Mỗi phần tử có `id`, `displayName`, `avatarUrl` và `isOnline`. `avatarUrl` có thể là `null`. |
| TC_USERS_02 | Gọi danh sách không gửi JWT | HTTP 401 |
| TC_USERS_03 | Dùng cùng số điện thoại để tìm tài khoản A bằng JWT của B, rồi lặp lại bằng JWT của chính A | HTTP 200 ở cả hai lần. Kết quả của B có ID của A, kết quả của A không có ID đó. |
| TC_USERS_04 | Với ít nhất hai người dùng khác, so sánh trang 1 và 2 với `pageSize=1` | HTTP 200 cho cả hai lần gọi. Hai trang trả hai ID khác nhau, đúng thứ tự theo tên hiển thị rồi theo ID nếu trùng tên. |
| TC_USERS_05 | Tìm theo một phần tên hiển thị hoặc theo số điện thoại khớp chính xác của người dùng kiểm thử | HTTP 200. Tập kết quả chứa ID kỳ vọng và `totalCount` phản ánh số tài khoản khớp. |

`GET /api/users` nhận các tham số `page`, `pageSize` (tối đa 100) và `search`. Kiểm tra danh sách không trả mật khẩu hoặc hash. Dùng tên hiển thị và số điện thoại kiểm thử có kết quả dự đoán được.

### 5.5. Xóa thành viên nhóm - Yêu cầu 15

| Test ID | Nội dung | Kết quả mong đợi |
| --- | --- | --- |
| TC_REMOVE_01 | Owner xóa thành viên | HTTP 204, thành viên mất quyền đọc tin nhắn (404) và nhóm biến mất khỏi danh sách của người đó. |
| TC_REMOVE_02 | Thành viên thường xóa người khác | HTTP 403, người bị nhắm tới vẫn đọc được nhóm. |

### 5.6. Thêm thành viên nhóm - Yêu cầu 16

| Test ID | Nội dung | Kết quả mong đợi |
| --- | --- | --- |
| TC_ADD_01 | Owner thêm thành viên hợp lệ đã kết bạn | HTTP 204, người vừa thêm thấy nhóm và đọc được lịch sử (200). |
| TC_ADD_02 | Thành viên thường thêm người khác | HTTP 403, người được nhắm tới vẫn không đọc được nhóm (404). |
| TC_ADD_03 | Owner thêm người chưa kết bạn và không có quan hệ chặn (#95, #96) | HTTP 204, nhóm xuất hiện trong danh sách của người vừa thêm và họ đọc được lịch sử (200). |

### 5.7. Giải tán nhóm - Yêu cầu 17

| Test ID | Nội dung | Kết quả mong đợi |
| --- | --- | --- |
| TC_DISSOLVE_01 | Owner giải tán nhóm có tin nhắn bình chọn | HTTP 204. |
| TC_DISSOLVE_02 | Thành viên thường giải tán nhóm | HTTP 403, nhóm vẫn truy cập được. |
| TC_DISSOLVE_03 | Truy cập nhóm đã giải tán | Nhóm biến mất khỏi danh sách của các thành viên còn lại. Lịch sử, bình chọn và giải tán lại trả 404. |

Kiểm tra dữ liệu thực và thông báo SignalR ở mức service/notifier bằng các unit test hiện có trong `ConversationServiceTests` và `ConnectionTrackerTests`. Workflow xuất kết quả TRX riêng. Kiểm tra POST/GET/DELETE bằng Postman trên API và SQL Server thật.

### 5.8. Tạo chat riêng khi chưa kết bạn - Issue #95

`TC_ADD_03` bao phủ yêu cầu bỏ điều kiện kết bạn khi thêm thành viên nhóm. Ca dưới đây bao phủ luồng chat riêng đã nêu trong kế hoạch hồi quy.

| Test ID | Nội dung | Kết quả mong đợi |
| --- | --- | --- |
| TC_DIRECT_01 | Tài khoản A tạo chat riêng với tài khoản B. Hai tài khoản chưa kết bạn, không chặn nhau và chưa có chat riêng với nhau. | HTTP 200, hội thoại xuất hiện trong danh sách của A và B với tên đối phương. C không có quyền nhìn thấy hội thoại. |

## 6. Tổng hợp số lượng test case

| Nhóm kiểm thử | Số lượng |
| --- | --- |
| Chính sách mật khẩu | 6 |
| Đăng ký bằng email | 4 |
| Đổi mật khẩu lần đầu | 5 |
| Danh sách người dùng | 5 |
| Xóa thành viên nhóm | 2 |
| Thêm thành viên nhóm | 3 |
| Giải tán nhóm | 3 |
| Tạo chat riêng khi chưa kết bạn | 1 |
| Tổng cộng | 29 |

## 7. Kiểm thử hồi quy

Rà soát các test case cũ bị ảnh hưởng bởi:

- Thay đổi chính sách mật khẩu.
- Thay đổi quy trình đăng ký và đăng nhập.
- Bắt buộc đổi mật khẩu lần đầu.
- Bỏ điều kiện kết bạn khi tạo chat riêng.
- Bỏ điều kiện kết bạn khi thêm thành viên.
- Thay đổi quyền quản lý nhóm.
- Các quy tắc OTP, upload và hội thoại từ PR #89.

Không coi thay đổi đúng yêu cầu mới là lỗi Backend.

## 8. Kiểm thử tự động trong CI

- Giữ nguyên 5 Smoke Test hiện có.
- Bổ sung test cho các API mới.
- Tạo dữ liệu kiểm thử độc lập.
- Không sử dụng tài khoản cá nhân hoặc dữ liệu thật.
- Không phụ thuộc vào Gmail thật trong CI.
- Không ghi mật khẩu hoặc JWT thật vào repository,
  log công khai hoặc báo cáo kiểm thử.
- Xuất báo cáo JUnit XML.

Workflow dùng Mailpit trên runner để nhận mật khẩu tạm và OTP của tài khoản thử nghiệm. Collection BE1 đọc hai giá trị này trong phiên chạy Postman. Xem [hướng dẫn chạy BE1](qa2-issue-104-be1-results.md#chạy-lại-bộ-postman-be1).

## 9. Tiêu chí hoàn thành

- Đáp ứng đầy đủ 7 yêu cầu được giao.
- Mỗi yêu cầu có ít nhất một ca thành công
  và một ca lỗi.
- Ghi nhận kết quả thực tế của từng test case.
- Báo cáo lỗi và Retest sau khi Backend sửa.
- Cập nhật Postman Collection và Smoke Test CI.
- GitHub Actions chạy thành công.
- Tạo Pull Request để trưởng nhóm nghiệm thu.

## 10. Trạng thái kiểm thử

- Ngày lập kế hoạch: 29/11/2026.
- Commit gốc của nhánh QA2: `7e285f7`.
- Nhánh: `qa/qa2-api-testing-104`.
- Bản ban đầu có 28 ca. Bản cập nhật bổ sung `TC_DIRECT_01`, nâng tổng số lên 29.
- BE1 (#91–#94): 20/20 ca PASS trên Postman local. Kết quả GitHub Actions được ghi nhận riêng.
- BE2 (#95–#96) đạt 9/9 ca trên backend CI. Xem [báo cáo BE2](qa2-issue-104-be2-results.md).
- Tổng cộng 29/29 ca PASS. Cả hai collection BE1 và BE2 đều chạy thành công trong [GitHub Actions #27](https://github.com/hbachfs/Connext/actions/runs/47342961469).

Danh sách test có thể được mở rộng khi phát hiện
thêm các trường hợp biên hoặc lỗi nghiệp vụ.

Refs #104.
