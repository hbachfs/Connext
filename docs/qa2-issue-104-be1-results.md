# Kết quả kiểm thử API BE1 — Issue #104

- Ngày kiểm thử: 01/12/2026.
- Mã nguồn Backend: `ecadedc` trên nhánh `develop`, tích hợp PR #110.
- Môi trường: Backend local tại `http://localhost:5232`, Postman và tài khoản kiểm thử.
- Căn cứ: phản hồi HTTP, ảnh chụp kết quả Postman và xác nhận của người thực hiện về dữ liệu mật khẩu.

| Phạm vi | Số ca | Kết quả |
| --- | ---: | --- |
| #91 — Chính sách mật khẩu | 6 | 6 PASS |
| #92 — Đăng ký bằng email | 4 | 4 PASS |
| #93 — Đổi mật khẩu lần đầu | 5 | 5 PASS |
| #94 — Danh sách người dùng | 5 | 5 PASS |
| #95–#96 — Chat riêng khi chưa kết bạn và quản lý nhóm | 9 | NOT RUN |

**Tổng cộng: 20 PASS, 9 NOT RUN trong 29 ca dự kiến.** Kết quả BE1 là kết quả kiểm thử chức năng bằng Postman trên máy local. Collection BE1 và workflow Smoke Test đã được bổ sung. Kết quả GitHub Actions được theo dõi riêng với lần chạy chức năng bằng Postman local.

## #91 — Chính sách mật khẩu

Mỗi ca được chạy trên cả `POST /api/auth/reset-password` và `PUT /api/users/me/password`. Các giá trị mật khẩu hợp lệ được nhập qua biến môi trường. Độ dài 8 ký tự và các nhóm ký tự của giá trị hợp lệ được ghi nhận theo dữ liệu thiết lập của người kiểm thử.

| Ca | Dữ liệu thử | Đặt lại mật khẩu | Đổi mật khẩu | Kết quả |
| --- | --- | --- | --- | --- |
| `TC_PWD_01` | Đúng 8 ký tự và đủ bốn nhóm ký tự | 204, Body trống | 204, Body trống | PASS |
| `TC_PWD_02` | 7 ký tự, đủ bốn nhóm ký tự | 400, lỗi `errors.NewPassword` | 400, lỗi `errors.NewPassword` | PASS |
| `TC_PWD_03` | Thiếu chữ hoa | 400, lỗi `errors.NewPassword` | 400, lỗi `errors.NewPassword` | PASS |
| `TC_PWD_04` | Thiếu chữ thường | 400, lỗi `errors.NewPassword` | 400, lỗi `errors.NewPassword` | PASS |
| `TC_PWD_05` | Thiếu chữ số | 400, lỗi `errors.NewPassword` | 400, lỗi `errors.NewPassword` | PASS |
| `TC_PWD_06` | Thiếu ký tự đặc biệt | 400, lỗi `errors.NewPassword` | 400, lỗi `errors.NewPassword` | PASS |

## #92 — Đăng ký bằng email

| Ca | Kết quả thực tế | Trạng thái |
| --- | --- | --- |
| `TC_REG_01` | HTTP 200 với `initialPasswordSentByEmail: true`. | PASS |
| `TC_REG_02` | HTTP 400 với thông báo email đã được đăng ký. | PASS |
| `TC_REG_03` | HTTP 400 với lỗi định dạng ở `errors.Email`. | PASS |
| `TC_REG_04` | Hộp thư nhận mật khẩu tạm. Người kiểm thử xác nhận mật khẩu đáp ứng chính sách. Đăng nhập bằng mật khẩu tạm trả HTTP 200. | PASS |

## #93 — Đổi mật khẩu lần đầu

| Ca | Kết quả thực tế | Trạng thái |
| --- | --- | --- |
| `TC_FIRST_01` | Đăng nhập bằng mật khẩu tạm trả HTTP 200, có JWT và `mustChangePassword: true`. | PASS |
| `TC_FIRST_02` | Trước khi đổi mật khẩu, `GET /api/users` trả HTTP 403 và mã `password_change_required`. | PASS |
| `TC_FIRST_03` | Đổi sang mật khẩu quá ngắn trả HTTP 400. Sau đó, `GET /api/users` vẫn trả HTTP 403 với cùng mã lỗi. | PASS |
| `TC_FIRST_04` | Đổi mật khẩu trả HTTP 204. Đăng nhập lại bằng mật khẩu mới trả HTTP 200 và `mustChangePassword: false`. | PASS |
| `TC_FIRST_05` | Dùng lại JWT ban đầu sau khi đổi mật khẩu thành công, `GET /api/users` trả HTTP 200. | PASS |

## #94 — Danh sách người dùng

| Ca | Kết quả thực tế | Trạng thái |
| --- | --- | --- |
| `TC_USERS_01` | HTTP 200. Phản hồi có `items`, `page`, `pageSize`, `totalCount` và các trường người dùng dự kiến. | PASS |
| `TC_USERS_02` | Request với No Auth trả HTTP 401. | PASS |
| `TC_USERS_03` | Cùng truy vấn theo số điện thoại A, JWT của A nhận 0 kết quả. JWT mới của B nhận đúng tài khoản A. Cả hai request hợp lệ trả HTTP 200. | PASS |
| `TC_USERS_04` | Trang 1 và trang 2 đều trả HTTP 200 với `pageSize: 1` và `totalCount: 8`. Hai ID khác nhau, thứ tự tên hiển thị phù hợp. | PASS |
| `TC_USERS_05` | Tìm theo một phần tên hiển thị trả HTTP 200, đúng tài khoản kỳ vọng và `totalCount: 1`. Ca `TC_USERS_03` cũng xác nhận tìm theo số điện thoại. | PASS |

## Chạy lại bộ Postman BE1

Import [collection BE1](../tests/qa2-smoke/qa2-be1.postman_collection.json) và chạy toàn bộ collection theo thứ tự mặc định với một vòng lặp trên database kiểm thử. Collection sinh ba tài khoản thử nghiệm và dùng biến chỉ tồn tại trong lần chạy. Địa chỉ mặc định là `http://localhost:5232` cho API và `http://localhost:8025` cho Mailpit.

Backend kiểm thử cần kết nối SMTP tới Mailpit. Khi chạy cả hai trên cùng máy, cấu hình SMTP dùng `Smtp__Host=127.0.0.1`, `Smtp__Port=1025`, `Smtp__From=qa2@example.test` và `Smtp__EnableSsl=false`. Giữ SMTP và API hộp thư ở local. Chỉ gửi và đọc thư của các tài khoản kiểm thử.

GitHub Actions tự khởi động SQL Server, Redis và Mailpit rồi chạy hai collection. Kiểm tra artifact `qa2-smoke-test-results` để xem `qa2-smoke.xml` và `qa2-be1.xml`. Chạy collection BE1 theo từng lượt trên một Backend mới để tránh giới hạn tần suất của các endpoint xác thực.

## Theo dõi sau đợt kiểm thử BE1

- Ngày 04/12/2026, cả hai collection BE1 và BE2 đều chạy thành công trong [GitHub Actions #27](https://github.com/hbachfs/Connext/actions/runs/47342961469). Kết quả của 9 ca thuộc #95–#96 được ghi trong [báo cáo BE2](qa2-issue-104-be2-results.md).
- Tài liệu tham chiếu: [Issue #104](https://github.com/hbachfs/Connext/issues/104) và [PR #110](https://github.com/hbachfs/Connext/pull/110).
