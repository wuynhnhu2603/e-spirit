# Kiểm tra bản bổ sung

## Đã thực hiện

- `python -m unittest discover -s tests -v`: **16 tests, OK**.
- `python -m compileall -q app alembic tests`: thành công.
- `python -m pip check`: không có phụ thuộc bị lỗi.
- Sinh SQL MySQL bằng `python -X utf8 -m alembic upgrade head --sql`: thành công từ migration đầu đến `a21b34c56d78`.
- Thử sinh SQL với mật khẩu cấu hình chứa ký tự `@`: thành công sau khi escape URL cho bộ đọc cấu hình Alembic.
- Đã giữ nguyên các file xử lý chatbot và lịch âm của bản ZIP gốc; có kiểm tra hồi quy HTTP gửi tin nhắn và đọc lịch.

## Phạm vi kiểm thử HTTP

1. Danh mục và dữ liệu mẫu khởi tạo lại không nhân đôi.
2. Khách/user thường không được gọi API quản trị.
3. Tạo bài công khai, tra cứu từ khóa, dịp, vùng, đường dẫn chia sẻ.
4. Cập nhật bài giữ nguyên slug, thay vùng áp dụng đúng.
5. Bài ẩn không xuất hiện qua danh sách, ID, slug hoặc nhận góp ý công khai.
6. Chặn xuất bản khi thiếu nội dung hoặc nguồn.
7. Chặn dữ liệu trắng, vùng lặp/rỗng, URL sai và danh mục không tồn tại.
8. Gửi và xử lý phản hồi; khách không nhận email/nội dung phản hồi qua API công khai.
9. Email không bắt buộc; góp ý trắng hoặc email sai bị từ chối.
10. Ràng buộc CSDL không cho admin thứ hai; API không cho đổi vai trò hoặc xóa admin.
11. Bootstrap không đổi mật khẩu admin đã tồn tại.
12. Bootstrap tạo được đúng một admin từ cấu hình.
13. Cập nhật bị từ chối không làm hỏng nội dung đang công khai.
14. Phân trang, thứ tự và lọc trạng thái.
15. OpenAPI chứa cả API mới và API cũ.
16. Đăng ký user thường, đăng nhập, chat, quyền sở hữu phiên và lịch âm vẫn hoạt động trong kiểm thử.

## Giới hạn thực tế

- Các kiểm thử HTTP dùng SQLite tạm với adapter session. Không có máy chủ MySQL/Docker trong môi trường thực hiện nên chưa chạy migration online trên MySQL 8.0 hoặc thử Docker Compose.
- Cần chạy `alembic upgrade head`, bootstrap và `/db-check` trên CSDL của nhóm trước khi ghép frontend hoặc triển khai.
- Chatbot giữ nguyên mock hiện có, chưa gọi API mô hình AI thật. Kiểm thử lịch kiểm tra API hoạt động, không chứng nhận độ chính xác thiên văn của mọi ngày.
- Bài mẫu chỉ là 6 khung nhập liệu đang ẩn, không phải nội dung nghi lễ hoàn chỉnh đã thẩm định.
- Checklist cá nhân, chia sẻ qua thiết bị và lưu PDF là phần frontend; bản backend cung cấp cấu trúc lễ vật và liên kết ổn định.
