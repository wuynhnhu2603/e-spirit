"""Add image_position and image_fit columns to articles.

Revision ID: c4d5e6f7a8b9
Revises: b3c4d5e6f7a8
Create Date: 2026-12-18 20:22:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c4d5e6f7a8b9"
down_revision: Union[str, Sequence[str], None] = "b3c4d5e6f7a8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("articles", sa.Column("image_position", sa.String(length=20), nullable=False, server_default="center"))
    op.add_column("articles", sa.Column("image_fit", sa.String(length=16), nullable=False, server_default="cover"))


def downgrade() -> None:
    op.drop_column("articles", "image_fit")
    op.drop_column("articles", "image_position")
