"""Public read/feedback routes and admin-only content management."""
from fastapi import APIRouter, Depends, File, Query, UploadFile, status

from app.api.deps import get_content_service, get_storage_service, require_admin
from app.services.storage_service import StorageService
from app.schemas.content import (
    ArticleCreate, ArticleListResponse, ArticleResponse, ArticleStatus,
    ArticleStatusUpdate, ArticleUpdate, CategoryResponse, FeedbackCreate,
    FeedbackListResponse, FeedbackReceipt, FeedbackResponse, FeedbackStatus,
    FeedbackStatusUpdate, HomeConfig,
)
from app.services.content_service import ContentService

public_router = APIRouter()
admin_router = APIRouter(dependencies=[Depends(require_admin)])


def article_filters(
    q: str | None = Query(None, max_length=200),
    occasion_id: int | None = Query(None, gt=0),
    region_id: int | None = Query(None, gt=0),
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
):
    return dict(q=q, occasion_id=occasion_id, region_id=region_id, page=page, page_size=page_size)


@public_router.get("/home-config", response_model=HomeConfig, summary="Cấu hình nội dung trang chủ")
async def get_home_config(service: ContentService = Depends(get_content_service)):
    return await service.get_home_config()


@public_router.get("/occasions", response_model=list[CategoryResponse], summary="Danh mục dịp lễ")
async def get_occasions(service: ContentService = Depends(get_content_service)):
    return await service.repo.occasions()


@public_router.get("/regions", response_model=list[CategoryResponse], summary="Danh mục vùng miền")
async def get_regions(service: ContentService = Depends(get_content_service)):
    return await service.repo.regions()


@public_router.get("/articles", response_model=ArticleListResponse, summary="Tra cứu nghi lễ / bài trang chủ")
async def get_articles(filters: dict = Depends(article_filters), service: ContentService = Depends(get_content_service)):
    return await service.list_articles(public=True, **filters)


@public_router.get("/articles/by-slug/{slug}", response_model=ArticleResponse, summary="Chi tiết bài theo slug chia sẻ")
async def get_article_by_slug(slug: str, service: ContentService = Depends(get_content_service)):
    return service.response(await service.get_article(slug=slug))


@public_router.get("/articles/{article_id}", response_model=ArticleResponse, summary="Chi tiết nghi lễ")
async def get_article(article_id: int, service: ContentService = Depends(get_content_service)):
    return service.response(await service.get_article(article_id))


@public_router.post("/articles/{article_id}/feedback", response_model=FeedbackReceipt,
                    status_code=status.HTTP_201_CREATED, summary="Góp ý bài viết, không cần đăng nhập")
async def submit_feedback(article_id: int, payload: FeedbackCreate,
                          service: ContentService = Depends(get_content_service)):
    return await service.submit_feedback(article_id, payload)


@admin_router.get("/articles", response_model=ArticleListResponse, summary="Admin tìm bài, gồm cả bài ẩn")
async def admin_articles(filters: dict = Depends(article_filters), status: ArticleStatus | None = None,
                         service: ContentService = Depends(get_content_service)):
    return await service.list_articles(public=False, status=status, **filters)


@admin_router.get("/articles/{article_id}", response_model=ArticleResponse, summary="Admin đọc bài để chỉnh sửa")
async def admin_article(article_id: int, service: ContentService = Depends(get_content_service)):
    return service.response(await service.get_article(article_id, public=False))


@admin_router.post("/articles", response_model=ArticleResponse, status_code=status.HTTP_201_CREATED,
                   summary="Thêm bài hướng dẫn")
async def create_article(payload: ArticleCreate, service: ContentService = Depends(get_content_service)):
    return await service.save_article(payload)


@admin_router.post("/articles/upload-image", summary="Tải ảnh minh họa bài viết từ máy lên")
async def upload_article_image(
    file: UploadFile = File(...),
    storage: StorageService = Depends(get_storage_service),
):
    return {"image_url": await storage.upload_article_image(file)}


@admin_router.put("/articles/{article_id}", response_model=ArticleResponse, summary="Thay thế nội dung chỉnh sửa của bài")
async def update_article(article_id: int, payload: ArticleUpdate,
                         service: ContentService = Depends(get_content_service)):
    return await service.save_article(payload, article_id)


@admin_router.patch("/articles/{article_id}/status", response_model=ArticleResponse, summary="Ẩn hoặc công khai bài")
async def article_status(article_id: int, payload: ArticleStatusUpdate,
                         service: ContentService = Depends(get_content_service)):
    return await service.change_status(article_id, payload.status)


@admin_router.get("/feedback", response_model=FeedbackListResponse, summary="Danh sách phản hồi")
async def list_feedback(status: FeedbackStatus | None = None,
                         article_id: int | None = Query(None, gt=0),
                         page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
                         service: ContentService = Depends(get_content_service)):
    return await service.list_feedback(status=status, article_id=article_id, page=page, page_size=page_size)


@admin_router.get("/feedback/{feedback_id}", response_model=FeedbackResponse, summary="Chi tiết phản hồi (riêng admin)")
async def feedback_detail(feedback_id: int, service: ContentService = Depends(get_content_service)):
    return service.feedback_response(await service.get_feedback(feedback_id))


@admin_router.patch("/feedback/{feedback_id}/status", response_model=FeedbackResponse, summary="Đánh dấu xử lý / mở lại phản hồi")
async def feedback_status(feedback_id: int, payload: FeedbackStatusUpdate,
                          service: ContentService = Depends(get_content_service)):
    return await service.change_feedback_status(feedback_id, payload.status)


@admin_router.delete("/feedback/{feedback_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Xóa phản hồi đã xử lý")
async def delete_feedback(feedback_id: int, service: ContentService = Depends(get_content_service)):
    await service.delete_feedback(feedback_id)
    return None


@admin_router.put("/home-config", response_model=HomeConfig, summary="Cập nhật cấu hình trang chủ")
async def update_home_config(payload: HomeConfig, service: ContentService = Depends(get_content_service)):
    return await service.update_home_config(payload)


@admin_router.post("/home-config/upload-image", summary="Tải ảnh nền trang chủ từ máy lên")
async def upload_home_image(
    file: UploadFile = File(...),
    storage: StorageService = Depends(get_storage_service),
):
    return {"image_url": await storage.upload_article_image(file, subdir="home")}
