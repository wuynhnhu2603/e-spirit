from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl, TypeAdapter, field_validator

_HTTP_URL_ADAPTER = TypeAdapter(HttpUrl)


ArticleStatus = Literal["hidden", "published"]
FeedbackStatus = Literal["pending", "handled"]
ImagePosition = Literal[
    "center", "top", "bottom", "left", "right",
    "top left", "top right", "bottom left", "bottom right",
]
ImageFit = Literal["cover", "contain"]


class InputModel(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Offering(InputModel):
    name: str = Field(min_length=1, max_length=200)
    note: str = Field(default="", max_length=1000)


class ReferenceSource(InputModel):
    title: str = Field(min_length=1, max_length=300)
    url: HttpUrl


class ArticleCreate(InputModel):
    title: str = Field(min_length=1, max_length=200)
    summary: str = Field(min_length=1, max_length=1000)
    image_url: str | None = Field(default=None, max_length=2048)
    image_position: ImagePosition = "center"
    image_fit: ImageFit = "cover"

    @field_validator("image_url", mode="before")
    @classmethod
    def validate_image_url(cls, value):
        if value is None:
            return None
        if isinstance(value, str):
            trimmed = value.strip()
            if not trimmed:
                return None
            if trimmed.startswith("/uploads/") and ".." not in trimmed:
                return trimmed
            return str(_HTTP_URL_ADAPTER.validate_python(trimmed))
        return str(_HTTP_URL_ADAPTER.validate_python(value))
    occasion_id: int = Field(gt=0)
    region_ids: list[int] = Field(min_length=1, max_length=3)
    overview: str = Field(default="", max_length=100000)
    ritual_time: str = Field(default="", max_length=20000)
    offerings: list[Offering] = Field(default_factory=list, max_length=200)
    arrangement: str = Field(default="", max_length=100000)
    procedure: str = Field(default="", max_length=100000)
    prayer: str = Field(default="", max_length=100000)
    notes: str = Field(default="", max_length=100000)
    reference_sources: list[ReferenceSource] = Field(default_factory=list, max_length=50)
    status: ArticleStatus = "hidden"

    @field_validator("region_ids")
    @classmethod
    def unique_regions(cls, value):
        if any(v <= 0 for v in value) or len(set(value)) != len(value):
            raise ValueError("Mã vùng miền phải dương và không trùng lặp.")
        return value


class ArticleUpdate(ArticleCreate):
    """Full replacement of editable fields; stable slug and ID are retained."""


class ArticleStatusUpdate(InputModel):
    status: ArticleStatus


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    slug: str


class ArticleCard(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    slug: str
    title: str
    summary: str
    image_url: str | None
    image_position: ImagePosition = "center"
    image_fit: ImageFit = "cover"
    occasion: CategoryResponse
    regions: list[CategoryResponse]
    status: ArticleStatus
    created_at: datetime
    updated_at: datetime
    share_url: str = ""


class ArticleResponse(ArticleCard):
    overview: str
    ritual_time: str
    offerings: list[Offering]
    arrangement: str
    procedure: str
    prayer: str
    notes: str
    reference_sources: list[ReferenceSource]


class ArticleListResponse(BaseModel):
    items: list[ArticleCard]
    total: int
    page: int
    page_size: int


class FeedbackCreate(InputModel):
    content: str = Field(min_length=1, max_length=5000)
    contact_email: EmailStr | None = None

    @field_validator("contact_email", mode="before")
    @classmethod
    def blank_email_is_optional(cls, value):
        return None if isinstance(value, str) and not value.strip() else value


class FeedbackReceipt(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    status: FeedbackStatus
    created_at: datetime


class FeedbackResponse(FeedbackReceipt):
    article_id: int
    article_title: str
    content: str
    contact_email: str | None
    handled_at: datetime | None


class FeedbackListResponse(BaseModel):
    items: list[FeedbackResponse]
    total: int
    page: int
    page_size: int


class FeedbackStatusUpdate(InputModel):
    status: FeedbackStatus


class HomeConfig(InputModel):
    hero_eyebrow: str = Field(default="Cẩm nang truyền thống", min_length=1, max_length=120)
    hero_title: str = Field(default="Tìm hiểu nghi lễ,\nchuẩn bị chu đáo", min_length=1, max_length=200)
    hero_description: str = Field(
        default="Tra cứu bài viết theo dịp lễ, phong tục từng vùng miền và chuẩn bị lễ vật đầy đủ.",
        min_length=1,
        max_length=500,
    )
    hero_image_url: str | None = Field(default=None, max_length=2048)
    hero_image_position: ImagePosition = "center"
    hero_image_fit: ImageFit = "cover"
    search_placeholder: str = Field(default="Nhập tên nghi lễ…", min_length=1, max_length=120)
    occasions_title: str = Field(default="Tra cứu theo dịp", min_length=1, max_length=120)
    articles_title: str = Field(default="Bài viết nghi lễ", min_length=1, max_length=120)
    featured_count: int = Field(default=6, ge=1, le=12)
    show_calendar: bool = True
    footer_tagline: str = Field(
        default="Tra cứu nghi lễ truyền thống và lịch âm Việt Nam.",
        min_length=1,
        max_length=250,
    )

    @field_validator("hero_image_url", mode="before")
    @classmethod
    def validate_hero_image_url(cls, value):
        return ArticleCreate.validate_image_url(value)
