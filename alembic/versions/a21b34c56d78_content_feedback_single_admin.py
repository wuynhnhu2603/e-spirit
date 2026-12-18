"""Ritual articles, categories, feedback and a single-admin database guard."""
from alembic import context, op
import sqlalchemy as sa
from sqlalchemy.dialects.mysql import LONGTEXT

CONTENT_TEXT = sa.Text().with_variant(LONGTEXT(), "mysql")

revision = "a21b34c56d78"
down_revision = "f1a2b3c4d5e6"
branch_labels = None
depends_on = None


def upgrade():
    if not context.is_offline_mode():
        count = op.get_bind().execute(sa.text("SELECT COUNT(*) FROM users WHERE LOWER(role) = 'admin'")).scalar_one()
        if count > 1:
            raise RuntimeError("Có nhiều admin trong dữ liệu cũ. Hãy chọn lại một admin trước khi chạy migration; không tự xóa tài khoản.")
    op.add_column("users", sa.Column("admin_slot", sa.Integer(), sa.Computed(
        "CASE WHEN LOWER(role) = 'admin' THEN 1 ELSE NULL END", persisted=False)))
    op.create_index("ux_users_single_admin", "users", ["admin_slot"], unique=True)
    for table in ("occasions", "regions"):
        op.create_table(table,
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("name", sa.String(100), nullable=False, unique=True),
            sa.Column("slug", sa.String(100), nullable=False, unique=True))
    op.create_table("articles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("slug", sa.String(240), nullable=False, unique=True),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("summary", sa.String(1000), nullable=False),
        sa.Column("image_url", sa.String(2048)),
        sa.Column("occasion_id", sa.Integer(), sa.ForeignKey("occasions.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("overview", CONTENT_TEXT, nullable=False),
        sa.Column("ritual_time", CONTENT_TEXT, nullable=False),
        sa.Column("offerings", sa.JSON(), nullable=False),
        sa.Column("arrangement", CONTENT_TEXT, nullable=False),
        sa.Column("procedure", CONTENT_TEXT, nullable=False),
        sa.Column("prayer", CONTENT_TEXT, nullable=False),
        sa.Column("notes", CONTENT_TEXT, nullable=False),
        sa.Column("reference_sources", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="hidden"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))
    op.create_index("ix_articles_occasion_id", "articles", ["occasion_id"])
    op.create_index("ix_articles_status_updated", "articles", ["status", "updated_at"])
    op.create_table("article_regions",
        sa.Column("article_id", sa.Integer(), sa.ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("region_id", sa.Integer(), sa.ForeignKey("regions.id", ondelete="RESTRICT"), primary_key=True))
    op.create_table("feedback",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("article_id", sa.Integer(), sa.ForeignKey("articles.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("contact_email", sa.String(254)),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("handled_at", sa.DateTime(timezone=True)))
    op.create_index("ix_feedback_article_id", "feedback", ["article_id"])
    op.create_index("ix_feedback_status_created", "feedback", ["status", "created_at"])


def downgrade():
    for table in ("feedback", "article_regions", "articles", "regions", "occasions"):
        op.drop_table(table)
    op.drop_index("ux_users_single_admin", table_name="users")
    op.drop_column("users", "admin_slot")
