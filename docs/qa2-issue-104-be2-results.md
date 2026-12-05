# Kiểm thử API BE2 — Issue #104

- Ngày chuẩn bị: 04/12/2026.
- Mã nguồn: `develop` tại commit `2079bd9`, đã tích hợp PR #116 và #118.
- Phạm vi: #95 (bỏ điều kiện kết bạn) và #96 (quyền owner và giải tán nhóm).
- Collection: [qa2-be2.postman_collection.json](../tests/qa2-smoke/qa2-be2.postman_collection.json).

## Kết quả kiểm thử trên Backend

**9/9 ca BE2 PASS trên backend kiểm thử** ngày 04/12/2026 tại commit `952509e`. Postman CLI đã chạy collection BE2 gồm 80 request và 137 assertion. Bộ smoke, bộ BE1 và bước kiểm thử hồi quy .NET cũng thành công. Báo cáo của lượt chạy được lưu trong artifact `qa2-smoke-test-results`. [GitHub Actions #27](https://github.com/hbachfs/Connext/actions/runs/47342961469).

| Mã ca | Kịch bản | HTTP mong đợi và kiểm tra trạng thái | Kết quả API thật |
| --- | --- | --- | --- |
| TC_DIRECT_01 | A tạo chat riêng với B khi chưa kết bạn | 200. A và B nhìn thấy cùng ID hội thoại, C không nhìn thấy. | PASS |
| TC_ADD_01 | Owner thêm bạn bè D vào nhóm | 204. D nhìn thấy nhóm và đọc được tin nhắn (200). | PASS |
| TC_ADD_02 | Thành viên thường B thêm D | 403. D vẫn bị từ chối đọc nhóm (404). | PASS |
| TC_ADD_03 | Owner thêm tài khoản E chưa kết bạn | 204. E nhìn thấy nhóm và đọc được tin nhắn (200). | PASS |
| TC_REMOVE_01 | Owner xóa thành viên D | 204. Nhóm biến mất khỏi danh sách D, đọc tin nhắn trả 404. | PASS |
| TC_REMOVE_02 | Thành viên thường B xóa D | 403. D vẫn đọc được nhóm (200). | PASS |
| TC_DISSOLVE_01 | Owner giải tán nhóm có tin nhắn bình chọn | 204. | PASS |
| TC_DISSOLVE_02 | Thành viên thường B giải tán nhóm | 403. B vẫn đọc được nhóm (200). | PASS |
| TC_DISSOLVE_03 | Truy cập nhóm sau khi giải tán | Danh sách A, B, C, E không còn nhóm. GET tin nhắn, GET bình chọn và DELETE lại trả 404. | PASS |

## Bổ sung kiểm thử hồi quy

- Không tạo trùng hội thoại 1-1. Từ chối tạo nhóm chỉ có hai người.
- Giữ quy tắc chặn người dùng đối với chat riêng và thêm vào nhóm.
- Admin khác owner cũng nhận 403 khi thêm, xóa thành viên hoặc giải tán nhóm.
- Chat riêng vẫn truy cập được sau khi nhóm bị giải tán.
- Workflow chạy `ConversationServiceTests` và `ConnectionTrackerTests`. Các test kiểm tra xóa dữ liệu liên quan, dọn kết nối và yêu cầu gửi sự kiện SignalR `ConversationRemoved` tới thành viên. Đây là kiểm tra service/notifier bằng unit test, tách biệt với kiểm thử sự kiện trực tiếp trên client.

## Chạy lại

Workflow [QA2 API Smoke Testing](../.github/workflows/qa2-api-testing.yml) chạy bộ Smoke cũ và BE1, khởi động lại API để đặt lại giới hạn tần suất xác thực, sau đó chạy bộ BE2. Dữ liệu thử gồm năm tài khoản độc lập A–E, tạo email trong hộp thư Mailpit và giữ thông tin đăng nhập trong phạm vi collection run. Nhóm và dữ liệu của ca kiểm thử được tạo trong database QA.

Để chạy local bằng Postman, dùng API tại `http://localhost:5232` và Mailpit tại `http://localhost:8025`, khởi động API trước một lượt chạy đầy đủ. Xem cấu hình SMTP trong [báo cáo BE1](qa2-issue-104-be1-results.md#chạy-lại-bộ-postman-be1).

Artifact `qa2-smoke-test-results` của GitHub Actions có các tệp sau.

- `qa2-smoke.xml`: Smoke Test gốc.
- `qa2-be1.xml`: BE1, xác nhận hồi quy.
- `qa2-be2.xml`: kết quả Postman BE2.
- `qa2-be2-regression.trx`: unit test hồi quy về dữ liệu và notifier.

Tham chiếu: [Issue #95](https://github.com/hbachfs/Connext/issues/95), [Issue #96](https://github.com/hbachfs/Connext/issues/96), [Issue #104](https://github.com/hbachfs/Connext/issues/104).
