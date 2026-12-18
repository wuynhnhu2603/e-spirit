"""Content and feedback records for the public ritual guide."""
from sqlalchemy import (
    Column, DateTime, ForeignKey, Index, Integer, JSON, String, Table, Text,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from sqlalchemy.dialects.mysql import LONGTEXT

from app.models.user import Base

CONTENT_TEXT = Text().with_variant(LONGTEXT(), "mysql")


article_regions = Table(
    "article_regions", Base.metadata,
    Column("article_id", Integer, ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True),
    Column("region_id", Integer, ForeignKey("regions.id", ondelete="RESTRICT"), primary_key=True),
)


class Occasion(Base):
    __tablename__ = "occasions"
    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False, unique=True)
    slug = Column(String(100), nullable=False, unique=True)


class Region(Base):
    __tablename__ = "regions"
    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False, unique=True)
    slug = Column(String(100), nullable=False, unique=True)


class Article(Base):
    __tablename__ = "articles"
    id = Column(Integer, primary_key=True)
    slug = Column(String(240), nullable=False, unique=True)
    title = Column(String(200), nullable=False)
    summary = Column(String(1000), nullable=False)
    image_url = Column(String(2048), nullable=True)
    image_position = Column(String(20), nullable=False, default="center")
    image_fit = Column(String(16), nullable=False, default="cover")
    occasion_id = Column(Integer, ForeignKey("occasions.id", ondelete="RESTRICT"), nullable=False, index=True)
    overview = Column(CONTENT_TEXT, nullable=False, default="")
    ritual_time = Column(CONTENT_TEXT, nullable=False, default="")
    offerings = Column(JSON, nullable=False, default=list)
    arrangement = Column(CONTENT_TEXT, nullable=False, default="")
    procedure = Column(CONTENT_TEXT, nullable=False, default="")
    prayer = Column(CONTENT_TEXT, nullable=False, default="")
    notes = Column(CONTENT_TEXT, nullable=False, default="")
    reference_sources = Column(JSON, nullable=False, default=list)
    status = Column(String(20), nullable=False, default="hidden")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
    occasion = relationship("Occasion", lazy="selectin")
    regions = relationship("Region", secondary=article_regions, lazy="selectin", order_by="Region.id")
    __table_args__ = (Index("ix_articles_status_updated", "status", "updated_at"),)


class Feedback(Base):
    __tablename__ = "feedback"
    id = Column(Integer, primary_key=True)
    article_id = Column(Integer, ForeignKey("articles.id", ondelete="RESTRICT"), nullable=False, index=True)
    content = Column(Text, nullable=False)
    contact_email = Column(String(254), nullable=True)
    status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    handled_at = Column(DateTime(timezone=True), nullable=True)
    article = relationship("Article", lazy="selectin")
    __table_args__ = (Index("ix_feedback_status_created", "status", "created_at"),)


class SiteSetting(Base):
    __tablename__ = "site_settings"
    key = Column(String(64), primary_key=True)
    value = Column(JSON, nullable=False, default=dict)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
