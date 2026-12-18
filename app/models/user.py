from datetime import datetime
# pyrefly: ignore [missing-import]
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Computed, Index
# pyrefly: ignore [missing-import]
from sqlalchemy.sql import func
# pyrefly: ignore [missing-import]
# pyrefly: ignore [missing-import]
from sqlalchemy.orm import DeclarativeBase, relationship


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), default="user", nullable=False)
    # A nullable UNIQUE virtual generated column permits many users but at most one admin.
    admin_slot = Column(Integer, Computed("CASE WHEN LOWER(role) = 'admin' THEN 1 ELSE NULL END", persisted=False))
    __table_args__ = (Index("ux_users_single_admin", "admin_slot", unique=True),)
    avatar_url = Column(String(500), nullable=True, default=None)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


    chat_sessions = relationship("ChatSession", back_populates="user", cascade="all, delete-orphan")