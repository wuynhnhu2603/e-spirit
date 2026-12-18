from datetime import datetime, timezone
import re
import unicodedata
from uuid import uuid4

from app.core.config import settings
from app.core.exceptions import BadRequestException, NotFoundException
from app.models.content import Article, Feedback
from app.schemas.content import ArticleCard, ArticleResponse, FeedbackResponse, HomeConfig


def article_slug(title):
    normalized = unicodedata.normalize("NFKD", title.replace("đ", "d").replace("Đ", "D"))
    ascii_title = normalized.encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z0-9]+", "-", ascii_title).strip("-")[:210] or "nghi-le"
    return f"{base}-{uuid4().hex[:8]}"


class ContentService:
    def __init__(self, repository):
        self.repo = repository

    def response(self, article, detail=True):
        schema = ArticleResponse if detail else ArticleCard
        result = schema.model_validate(article)
        result.share_url = f"{settings.PUBLIC_SITE_URL.rstrip('/')}/articles/{article.slug}"
        return result

    async def get_article(self, article_id=None, slug=None, public=True):
        article = await self.repo.article(article_id=article_id, slug=slug, public=public)
        if article is None:
            raise NotFoundException("Không tìm thấy bài hướng dẫn.")
        return article

    async def list_articles(self, **filters):
        articles, total = await self.repo.articles(**filters)
        return {"items": [self.response(a, detail=False) for a in articles], "total": total,
                "page": filters.get("page", 1), "page_size": filters.get("page_size", 12)}

    @staticmethod
    def validate_publication(article):
        if article.status != "published":
            return
        required = ("overview", "ritual_time", "arrangement", "procedure", "prayer", "notes")
        missing = [name for name in required if not getattr(article, name, "").strip()]
        if not article.offerings:
            missing.append("offerings")
        if not article.reference_sources:
            missing.append("reference_sources")
        if missing:
            raise BadRequestException("Cần hoàn thiện nội dung và nguồn trước khi công khai.", details={"fields": missing})

    async def save_article(self, payload, article_id=None):
        occasion = await self.repo.occasion(payload.occasion_id)
        regions = await self.repo.selected_regions(payload.region_ids)
        if occasion is None:
            raise BadRequestException("Dịp lễ không tồn tại.")
        if len(regions) != len(payload.region_ids):
            raise BadRequestException("Có vùng miền không tồn tại.")
        # Validate a detached candidate so rejected publication cannot dirty an existing record.
        data = payload.model_dump(mode="json", exclude={"region_ids"})
        candidate = Article(**data)
        self.validate_publication(candidate)
        if article_id is None:
            article = candidate
            article.slug = article_slug(payload.title)
        else:
            article = await self.get_article(article_id, public=False)
            for key, value in data.items():
                setattr(article, key, value)
            article.updated_at = datetime.now(timezone.utc)
        article.occasion = occasion
        article.regions = regions
        await self.repo.save(article)
        return self.response(await self.get_article(article.id, public=False))

    async def change_status(self, article_id, status):
        article = await self.get_article(article_id, public=False)
        if status == "published":
            candidate = Article(status=status, **{key: getattr(article, key) for key in (
                "overview", "ritual_time", "arrangement", "procedure", "prayer", "notes", "offerings", "reference_sources"
            )})
            self.validate_publication(candidate)
        article.status = status
        article.updated_at = datetime.now(timezone.utc)
        await self.repo.save(article)
        return self.response(await self.get_article(article.id, public=False))

    async def submit_feedback(self, article_id, payload):
        await self.get_article(article_id, public=True)
        feedback = Feedback(article_id=article_id, content=payload.content,
                            contact_email=str(payload.contact_email) if payload.contact_email else None,
                            status="pending")
        return await self.repo.save(feedback)

    @staticmethod
    def feedback_response(feedback):
        return FeedbackResponse(
            id=feedback.id, article_id=feedback.article_id, article_title=feedback.article.title,
            content=feedback.content, contact_email=feedback.contact_email, status=feedback.status,
            created_at=feedback.created_at, handled_at=feedback.handled_at,
        )

    async def get_feedback(self, feedback_id):
        feedback = await self.repo.feedback(feedback_id)
        if feedback is None:
            raise NotFoundException("Không tìm thấy phản hồi.")
        return feedback

    async def list_feedback(self, **filters):
        items, total = await self.repo.feedback_list(**filters)
        return {"items": [self.feedback_response(f) for f in items], "total": total,
                "page": filters.get("page", 1), "page_size": filters.get("page_size", 20)}

    async def change_feedback_status(self, feedback_id, status):
        feedback = await self.get_feedback(feedback_id)
        if feedback.status != status:
            feedback.status = status
            feedback.handled_at = datetime.now(timezone.utc) if status == "handled" else None
            await self.repo.save(feedback)
        return self.feedback_response(await self.get_feedback(feedback_id))

    async def delete_feedback(self, feedback_id):
        feedback = await self.get_feedback(feedback_id)
        if feedback.status != "handled":
            raise BadRequestException("Chỉ có thể xóa phản hồi đã được đánh dấu đã xử lý.")
        await self.repo.delete(feedback)

    async def get_home_config(self) -> HomeConfig:
        setting = await self.repo.get_setting("home")
        if setting is None or not isinstance(setting.value, dict):
            return HomeConfig()
        allowed = HomeConfig.model_fields.keys()
        cleaned = {k: v for k, v in setting.value.items() if k in allowed}
        return HomeConfig.model_validate({**HomeConfig().model_dump(), **cleaned})

    async def update_home_config(self, payload: HomeConfig) -> HomeConfig:
        saved = await self.repo.save_setting("home", payload.model_dump(mode="json"))
        return HomeConfig.model_validate(saved.value)
