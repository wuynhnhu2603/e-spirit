"""Idempotent bootstrap: python -m app.seed [--demo] [--catalogs-only]."""
import argparse
import asyncio
import sys

from sqlalchemy import func, or_, select

from app.core.config import settings
from app.core.database import AsyncSessionLocal, engine
from app.core.security import get_password_hash
from app.models import Article, Occasion, Region, User
from app.schemas.user import UserRegisterRequest
from app.services.content_service import article_slug


OCCASIONS = (
    ("tet", "Tết"), ("gio", "Giỗ"), ("nhap-trach", "Nhập trạch"),
    ("khai-truong", "Khai trương"), ("mung-mot", "Mùng Một"), ("ngay-ram", "Ngày Rằm"),
)
REGIONS = (("bac", "Miền Bắc"), ("trung", "Miền Trung"), ("nam", "Miền Nam"))


async def seed_catalogs(db):
    for model, entries in ((Occasion, OCCASIONS), (Region, REGIONS)):
        for slug, name in entries:
            current = (await db.execute(select(model).where(model.slug == slug))).scalar_one_or_none()
            if current is None:
                db.add(model(slug=slug, name=name))
    await db.commit()


async def seed_admin(db):
    admins = list((await db.execute(select(User).where(func.lower(User.role) == "admin"))).scalars().all())
    if len(admins) > 1:
        raise ValueError("Có nhiều admin. Hãy chọn lại một admin trước khi bootstrap.")
    if admins:
        print("Admin already exists; account and password unchanged.")
        return
    if not all((settings.ADMIN_USERNAME, settings.ADMIN_EMAIL, settings.ADMIN_PASSWORD)):
        raise ValueError("Cần đặt ADMIN_USERNAME, ADMIN_EMAIL và ADMIN_PASSWORD trong .env trước khi bootstrap admin.")
    payload = UserRegisterRequest(username=settings.ADMIN_USERNAME, email=settings.ADMIN_EMAIL, password=settings.ADMIN_PASSWORD)
    if not payload.username.strip() or len(payload.password) < 8:
        raise ValueError("Tên admin không được trống; mật khẩu bootstrap phải có ít nhất 8 ký tự.")
    duplicate = (await db.execute(select(User).where(or_(
        User.username == payload.username, User.email == str(payload.email)
    )))).scalar_one_or_none()
    if duplicate:
        raise ValueError("Tên hoặc email bootstrap đã thuộc tài khoản khác; không tự đổi vai trò tài khoản đó.")
    db.add(User(username=payload.username, email=str(payload.email),
                hashed_password=get_password_hash(payload.password), role="admin"))
    await db.commit()
    print("Single admin created. Password is not logged.")


async def seed_demo_articles(db):
    """Six hidden editorial templates, NOT verified religious source material."""
    regions = list((await db.execute(select(Region).order_by(Region.id))).scalars().all())
    occasions = list((await db.execute(select(Occasion).order_by(Occasion.id))).scalars().all())
    for occasion in occasions:
        title = f"[MẪU CHƯA DUYỆT] Hướng dẫn nghi lễ: {occasion.name}"
        slug = "demo-" + article_slug(occasion.name).rsplit("-", 1)[0]
        current = (await db.execute(select(Article).where(Article.slug == slug))).scalar_one_or_none()
        if current:
            continue
        article = Article(
            slug=slug, title=title, occasion_id=occasion.id, status="hidden",
            summary="Bản mẫu nhập liệu để kiểm tra giao diện admin; cần biên soạn và kiểm tra nguồn trước khi công khai.",
            overview="Biên tập viên bổ sung ý nghĩa và phạm vi áp dụng của nghi lễ.",
            ritual_time="Bổ sung thời điểm thực hiện dựa trên nguồn tham khảo đã kiểm tra.",
            offerings=[{"name": "Lễ vật mẫu — cần thay bằng dữ liệu đã duyệt", "note": "Dùng để thử tạo checklist; không phải hướng dẫn thực hành."}],
            arrangement="Bổ sung hướng dẫn bày lễ và hình minh họa phù hợp vùng miền.",
            procedure="Bổ sung trình tự thực hiện đã được kiểm tra nội dung.",
            prayer="Bổ sung văn khấn tham khảo kèm nguồn và phạm vi áp dụng.",
            notes="Mẫu chưa duyệt. Không công khai khi chưa thay các nội dung mẫu và thêm nguồn thật.",
            reference_sources=[], regions=regions,
        )
        db.add(article)
    await db.commit()
    print("Six hidden editorial templates are ready; none were published.")


async def run(args):
    try:
        async with AsyncSessionLocal() as db:
            if not args.catalogs_only:
                await seed_admin(db)
            await seed_catalogs(db)
            if args.demo:
                await seed_demo_articles(db)
        print("Bootstrap complete; rerunning does not duplicate records.")
    finally:
        await engine.dispose()


def main():
    # Preserve Vietnamese error/help text on Windows consoles with legacy encodings.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--demo", action="store_true", help="Tạo 6 bản mẫu bài viết đang ẩn")
    parser.add_argument("--catalogs-only", action="store_true", help="Không tạo admin, chỉ khởi tạo dữ liệu nội dung")
    args = parser.parse_args()
    try:
        asyncio.run(run(args))
    except ValueError as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
