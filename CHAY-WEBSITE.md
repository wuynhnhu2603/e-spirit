# Chạy website Cẩm nang thờ cúng trên Windows

Gói `espirit-fullstack.zip` chứa cả giao diện lẫn backend. Giải nén vào một thư mục riêng. Mở thư mục **espirit-fullstack** có `requirements.txt`, `app` và `frontend`. Trong thanh địa chỉ File Explorer, gõ `powershell` rồi nhấn Enter. Các lệnh bên dưới chạy từ cửa sổ đó.

## Cài lần đầu

Cần Python 3.12 và MySQL 8. Nếu đã dùng bản backend trước, dùng lại thông tin kết nối MySQL và SECRET_KEY trong file .env của bạn. Sao lưu CSDL đang dùng trước khi chạy migration.

```powershell
Test-Path .\requirements.txt
$espiritPython = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'
& $espiritPython -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Lệnh đầu phải trả về `True`. Nếu Python được cài ở vị trí khác, thay giá trị `$espiritPython` bằng đường dẫn tới python.exe của máy đó.

Trong `.env`, điền các giá trị sau.

| Biến | Giá trị trên máy chạy website |
|---|---|
| MYSQL_SERVER, MYSQL_PORT | Thường là 127.0.0.1 và 3306 |
| MYSQL_DB | Tên database MySQL dành cho dự án |
| MYSQL_USER, MYSQL_PASSWORD | Tài khoản MySQL có quyền tạo bảng và đọc, ghi database đó |
| SECRET_KEY | Khóa bí mật của backend. Với dự án mới, tạo bằng lệnh bên dưới |
| ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD | Thông tin tạo admin duy nhất. Dùng email đúng định dạng và mật khẩu từ 8 ký tự |
| PUBLIC_SITE_URL | Để trống khi chạy trên máy. Khi triển khai, có thể điền địa chỉ công khai của website |
| GEMINI_API_KEY | Khóa API AI, chỉ đặt ở backend hoặc phần Environment của Render; không đưa vào frontend hay Git |
| GEMINI_MODEL | Tùy chọn; tên model AI. Có thể để trống để dùng giá trị mặc định |

Tạo khóa cho một môi trường mới bằng lệnh này rồi chép kết quả vào SECRET_KEY trong .env.

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

Khi triển khai trên Render, mở **Dashboard → dịch vụ web → Environment**, thêm `GEMINI_API_KEY` với khóa mới, lưu và triển khai lại dịch vụ. Khóa từng được gửi trong tin nhắn hoặc đưa vào Git cần được thu hồi trước; không dùng lại khóa đã lộ.

Nếu dùng MySQL mới, tạo database trước trong MySQL Workbench. Ví dụ dưới đây dùng tên `espirit`, tương ứng `MYSQL_DB=espirit`.

```sql
CREATE DATABASE IF NOT EXISTS espirit CHARACTER SET utf8mb4;
```

## Khởi tạo và mở website

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.seed --demo
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Mở [trang chủ](http://127.0.0.1:8000/) hoặc [trang quản trị](http://127.0.0.1:8000/admin/articles). Giữ PowerShell mở trong lúc sử dụng. Những lần sau chỉ cần chạy lại lệnh uvicorn. Nhấn Ctrl+C để dừng.

## Thử một vòng trước khi trình bày

1. Đăng nhập bằng admin đã tạo. Trong **Quản lý bài viết**, chọn một bản mẫu, biên tập các mục, điền lễ vật và nguồn tham khảo, chọn **Đã đăng**, rồi bấm **Lưu bài viết**. Sáu bản mẫu ban đầu đều đang ẩn nên trang công khai sẽ trống cho đến khi có bài được đăng.
2. Mở **Tra cứu nghi lễ**, tìm bài vừa đăng. Đánh dấu hoặc thêm một lễ vật ở checklist bên phải rồi tải lại trang để xem tiến độ đã lưu.
3. Bấm **Xuất PDF checklist** và chọn **Lưu dưới dạng PDF** trong hộp thoại in. Nút **Chia sẻ bài viết** dùng liên kết của bài. Khi website chạy trên 127.0.0.1, liên kết này chỉ mở được trên máy đang chạy.
4. Gửi **Góp ý nội dung bài viết**, sau đó vào **Quản trị → Phản hồi, góp ý** để xem và đánh dấu đã xử lý.
5. Vào **Lịch âm** để chọn ngày và đổi âm dương. Vào **Trợ lý** sau khi đăng nhập, thử hỏi “Mâm cúng cần chuẩn bị lễ vật gì?”. Chatbot gọi API chat của backend và nhận câu trả lời mẫu theo từ khóa.

## Chia sẻ với nhóm

Gửi cả file **espirit-fullstack.zip**. Mỗi người giải nén và cấu hình .env trên máy mình. Nội dung bạn nhập vào MySQL và tiến độ checklist trên trình duyệt được lưu riêng với mã nguồn.

## Vị trí mã nguồn

- `frontend/index.html` và `frontend/assets/` chứa giao diện tiếng Việt, CSS và JavaScript.
- `app/main.py` phục vụ cả trang web và API tại cùng địa chỉ. Frontend gọi các đường dẫn tương đối bắt đầu với `/api/v1`.
- `app/`, `alembic/` và `FRONTEND_INTEGRATION.md` chứa backend, migration và đặc tả API.
- `tests/` chứa kiểm thử API và kiểm thử trình duyệt. Chạy web bình thường chỉ cần các gói trong requirements.txt.

