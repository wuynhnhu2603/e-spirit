# Backend bổ sung cho website cẩm nang thờ cúng

Bản này bổ sung bài viết, danh mục, phản hồi và quy tắc một admin. Các API chatbot, tài khoản người dùng và lịch âm hiện có được giữ lại. Chatbot vẫn là mock trả lời theo từ khóa, chưa kết nối dịch vụ AI thật.

## 1. Cài đặt và cập nhật CSDL

Dùng Python 3.10+ và MySQL 8.0. `requirements.txt` đã đổi sang `sqlalchemy[asyncio]` để cài phần phụ thuộc bắt buộc cho AsyncSession.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Điền kết nối MySQL, `SECRET_KEY` ngẫu nhiên của môi trường, `PUBLIC_SITE_URL` là địa chỉ frontend, và `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` trong `.env`. Không đưa `.env` lên Git.

Trước khi nâng cấp một CSDL đang dùng, sao lưu dữ liệu. Chạy:

```powershell
alembic upgrade head
python -m app.seed --demo
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- `app.seed` tạo admin nếu chưa có, nhập danh mục và không đổi mật khẩu admin đã tồn tại.
- `--demo` thêm 6 bài mẫu **đang ẩn** để kiểm tra form admin. Các bài là khung nhập liệu chưa được thẩm định, không phải bài hướng dẫn hoàn chỉnh để công khai. Cần thay nội dung và bổ sung nguồn thật trước khi xuất bản.
- Nếu chỉ muốn danh mục, không tạo admin: `python -m app.seed --catalogs-only`.
- Nếu CSDL cũ có nhiều hơn một admin, migration dừng trước khi thêm bảng. Người quản lý phải chủ động chọn lại một admin; migration không tự xóa hoặc hạ quyền tài khoản.
- Không chạy `Base.metadata.create_all` thay cho migration trên CSDL đang dùng.
- Docker vẫn chạy được như dự án gốc: `docker compose up --build -d`. Sau khi API sẵn sàng, chạy `docker compose exec api python -m app.seed --demo`.
- Mở `http://127.0.0.1:8000/docs` để xem và thử API.

## 2. Tài khoản và phân quyền

Đăng nhập bằng `POST /api/v1/auth/login`, body:

```json
{"username": "<ADMIN_USERNAME>", "password": "<ADMIN_PASSWORD>"}
```

Gửi `Authorization: Bearer <access_token>` với mọi API `/api/v1/admin/...`. Không đặt mật khẩu hoặc token cố định trong mã frontend. Khi đăng xuất, frontend xóa token đang giữ; backend giữ cơ chế JWT có hạn dùng của dự án gốc, chưa có danh sách thu hồi token.

Vẫn giữ đăng ký **user thường** để không làm hỏng chatbot yêu cầu đăng nhập. Người đăng ký không chọn được vai trò admin. API cập nhật không cho đổi vai trò, API xóa không cho xóa admin; CSDL có thêm generated column và unique index để ngăn admin thứ hai kể cả khi hai yêu cầu chạy đồng thời.

## 3. API mới

Tiền tố chung: `/api/v1`.

| Method | Đường dẫn | Quyền | Mục đích |
|---|---|---|---|
| GET | `/occasions` | Khách | Danh mục dịp lễ |
| GET | `/regions` | Khách | Danh mục vùng miền |
| GET | `/articles` | Khách | Bài công khai, tìm kiếm/lọc/phân trang |
| GET | `/articles/{id}` | Khách | Chi tiết bài công khai |
| GET | `/articles/by-slug/{slug}` | Khách | Chi tiết theo slug ổn định |
| POST | `/articles/{id}/feedback` | Khách | Gửi góp ý bài đang công khai |
| GET | `/admin/articles` | Admin | Tất cả bài, gồm bài ẩn |
| GET | `/admin/articles/{id}` | Admin | Đọc nội dung để sửa |
| POST | `/admin/articles` | Admin | Tạo bài |
| PUT | `/admin/articles/{id}` | Admin | Lưu toàn bộ form chỉnh sửa |
| PATCH | `/admin/articles/{id}/status` | Admin | Công khai/ẩn |
| GET | `/admin/feedback` | Admin | Danh sách phản hồi |
| GET | `/admin/feedback/{id}` | Admin | Chi tiết và email nếu có |
| PATCH | `/admin/feedback/{id}/status` | Admin | Đánh dấu đã xử lý hoặc mở lại |

### Danh sách, trang chủ và bộ lọc

`GET /articles?q=nhập%20trạch&occasion_id=3&region_id=3&page=1&page_size=12`

- Bộ lọc kết hợp bằng AND; tìm tiêu đề không phân biệt hoa/thường. Ký tự `%`, `_` trong từ khóa được xem là ký tự tìm kiếm, không biến thành wildcard.
- `page >= 1`, `1 <= page_size <= 100`. `q` tối đa 200 ký tự.
- Phản hồi: `{ "items": [...], "total": 12, "page": 1, "page_size": 12 }`.
- Trang chủ dùng `/articles?page_size=6` lấy các bài cập nhật gần nhất, cộng `/occasions`. Không có màn hình quản lý banner riêng trong phạm vi hiện tại.
- Admin có thêm `status=hidden` hoặc `status=published` khi gọi `/admin/articles`.
- Bài ẩn không có trong kết quả công khai và trả 404 qua cả ID lẫn slug.

### Tạo và sửa bài

`POST /admin/articles` và `PUT /admin/articles/{id}` dùng cùng cấu trúc form. `PUT` là thay thế toàn bộ trường chỉnh sửa; frontend phải gửi đầy đủ form hiện tại, không gửi một phần như PATCH.

Ví dụ **bài ẩn dùng để kiểm tra**, không phải hướng dẫn nghi lễ thực tế:

```json
{
  "title": "Bài mẫu nhập trạch",
  "summary": "Bản mẫu cần biên tập trước khi công khai.",
  "image_url": null,
  "occasion_id": 3,
  "region_ids": [1, 3],
  "overview": "",
  "ritual_time": "",
  "offerings": [{"name": "Lễ vật minh họa", "note": "Thay bằng dữ liệu đã duyệt"}],
  "arrangement": "",
  "procedure": "",
  "prayer": "",
  "notes": "",
  "reference_sources": [],
  "status": "hidden"
}
```

Luôn lấy ID dịp/vùng thực tế từ API, không hardcode các ID ví dụ. Một bài thuộc một dịp và 1–3 vùng, không nhận vùng lặp. Nguồn thật có dạng `{"title":"Tên nguồn", "url":"https://..."}`; API kiểm tra định dạng, không xác minh độ tin cậy của website.

Muốn `published`, bài phải có đủ tổng quan, thời điểm, bày lễ, trình tự, văn khấn, lưu ý, ít nhất một lễ vật và một nguồn. Nếu chưa đủ, API trả 400 và danh sách trường thiếu; bài cũ không bị thay đổi. Không tự động xuất bản các bài mẫu.

Chi tiết trả thêm `occasion`, `regions`, `slug`, `created_at`, `updated_at` và `share_url`. Khi sửa tiêu đề, slug giữ nguyên để liên kết đã chia sẻ không bị hỏng. Giới hạn trường và dữ liệu lỗi xem tại `/docs`. Phạm vi hiện tại dùng URL ảnh, chưa có API upload ảnh bài viết riêng.

`PATCH /admin/articles/{id}/status`: `{"status":"hidden"}` hoặc `{"status":"published"}`.

### Checklist, chia sẻ, PDF trên frontend

- Đặt checklist bên phải nội dung ở trang 03; không thêm navbar bên trái.
- Khởi tạo checklist từ mảng `offerings`, mỗi mục có `name`, `note`. Lưu bản người dùng chỉnh sửa và trạng thái đã chuẩn bị trên trình duyệt theo `article.id`; không cần đăng nhập hoặc gọi API lưu tiến độ.
- `share_url` có dạng `<PUBLIC_SITE_URL>/articles/<slug>`. Nếu chưa cấu hình origin, trả đường dẫn tương đối `/articles/<slug>`. Frontend cần có route tương ứng và gọi API `by-slug`; không nhầm đường dẫn frontend với API backend.
- Nút chia sẻ dùng cơ chế chia sẻ/sao chép của trình duyệt, không gửi email hoặc tin nhắn tự động.
- Xuất PDF checklist thực hiện ở frontend bằng bố cục in riêng và hộp thoại lưu PDF; giữ đúng danh sách và trạng thái hiện tại, phân trang A4, không đưa email/góp ý vào bản in. Backend không có API xuất PDF vì không giữ checklist cá nhân.
- Không hiển thị nội dung bài hoặc phản hồi bằng HTML thô không được xử lý an toàn. Backend lưu nội dung hướng dẫn dạng văn bản.

### Gửi và quản lý phản hồi

`POST /articles/{id}/feedback`:

```json
{"content":"Nhờ bổ sung nguồn tham khảo cho phần văn khấn.","contact_email":null}
```

- Không cần đăng nhập. Nội dung bắt buộc, sau khi bỏ khoảng trắng phải còn ký tự, tối đa 5.000 ký tự. Email tùy chọn; `""` được coi là không cung cấp.
- Thành công 201, chỉ trả `id`, `status`, `created_at`. Không trả email/nội dung qua API công khai và không có danh sách góp ý công khai.
- Admin lọc `/admin/feedback?status=pending&article_id=3&page=1&page_size=20`.
- Admin cập nhật trạng thái với `{"status":"handled"}` hoặc `{"status":"pending"}`. `handled_at` được đặt/xóa tương ứng. Đánh dấu xử lý không tự sửa bài hoặc gửi email trả lời.
- Admin mở bài liên quan bằng `article_id` trong phản hồi để chỉnh sửa.

## 4. Cấu trúc bổ sung

- `models/content.py`: 5 bảng `occasions`, `regions`, `articles`, `article_regions`, `feedback`.
- `schemas/content.py`: kiểm tra dữ liệu và định dạng phản hồi.
- `repositories/content_repository.py`: truy vấn, lọc, phân trang, lưu dữ liệu.
- `services/content_service.py`: nghiệp vụ công khai bài, liên kết chia sẻ, góp ý.
- `api/v1/endpoints/content.py`: API công khai và admin.
- `seed.py`: khởi tạo admin/danh mục/bài mẫu, chạy lại an toàn.
- `alembic/versions/a21b34c56d78_content_feedback_single_admin.py`: migration mới, giữ các bảng và dữ liệu chat cũ.

## 5. Kiểm thử

```powershell
python -m unittest discover -s tests -v
python -m compileall -q app alembic tests
```

Kiểm thử HTTP dùng SQLite tạm và adapter cho SQLAlchemy session, không cần CSDL bên ngoài và không sửa MySQL của bạn. Có kiểm tra phân quyền, bài ẩn, tìm kiếm, cập nhật, góp ý, một admin, bootstrap và hồi quy đăng nhập/chat/lịch âm. Cần kiểm tra thêm `alembic upgrade head`, bootstrap và `/db-check` trên MySQL 8.0 của nhóm trước khi triển khai thực tế.

Không có thư viện ứng dụng mới ngoài việc khai báo đúng extra `asyncio` của SQLAlchemy đã có. Không có API AI mới hoặc dữ liệu nghi lễ đã được nghiên cứu trong bản bổ sung này.
