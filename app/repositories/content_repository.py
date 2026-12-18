from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.models.content import Article, Feedback, Occasion, Region, SiteSetting


class ContentRepository:
    def __init__(self, db):
        self.db = db

    async def occasions(self):
        return list((await self.db.execute(select(Occasion).order_by(Occasion.id))).scalars().all())

    async def regions(self):
        return list((await self.db.execute(select(Region).order_by(Region.id))).scalars().all())

    async def occasion(self, item_id):
        return (await self.db.execute(select(Occasion).where(Occasion.id == item_id))).scalar_one_or_none()

    async def selected_regions(self, item_ids):
        return list((await self.db.execute(select(Region).where(Region.id.in_(item_ids)).order_by(Region.id))).scalars().all())

    async def article(self, article_id=None, slug=None, public=False):
        stmt = select(Article).options(selectinload(Article.occasion), selectinload(Article.regions))
        stmt = stmt.where(Article.id == article_id) if article_id is not None else stmt.where(Article.slug == slug)
        if public:
            stmt = stmt.where(Article.status == "published")
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def articles(self, *, public, q=None, occasion_id=None, region_id=None, status=None, page=1, page_size=12):
        conditions = []
        if public:
            conditions.append(Article.status == "published")
        elif status:
            conditions.append(Article.status == status)
        if q and q.strip():
            conditions.append(func.lower(Article.title).contains(q.strip().lower(), autoescape=True))
        if occasion_id:
            conditions.append(Article.occasion_id == occasion_id)
        if region_id:
            conditions.append(Article.regions.any(Region.id == region_id))
        total = (await self.db.execute(select(func.count(Article.id)).where(*conditions))).scalar_one()
        stmt = (
            select(Article).where(*conditions)
            .options(selectinload(Article.occasion), selectinload(Article.regions))
            .order_by(Article.updated_at.desc(), Article.id.desc())
            .offset((page - 1) * page_size).limit(page_size)
        )
        return list((await self.db.execute(stmt)).scalars().all()), total

    async def save(self, entity):
        self.db.add(entity)
        try:
            await self.db.commit()
        except Exception:
            await self.db.rollback()
            raise
        await self.db.refresh(entity)
        return entity

    async def feedback_list(self, *, status=None, article_id=None, page=1, page_size=20):
        conditions = []
        if status:
            conditions.append(Feedback.status == status)
        if article_id:
            conditions.append(Feedback.article_id == article_id)
        total = (await self.db.execute(select(func.count(Feedback.id)).where(*conditions))).scalar_one()
        stmt = (
            select(Feedback).where(*conditions).options(selectinload(Feedback.article))
            .order_by(Feedback.created_at.desc(), Feedback.id.desc())
            .offset((page - 1) * page_size).limit(page_size)
        )
        return list((await self.db.execute(stmt)).scalars().all()), total

    async def feedback(self, feedback_id):
        return (await self.db.execute(
            select(Feedback).where(Feedback.id == feedback_id).options(selectinload(Feedback.article))
        )).scalar_one_or_none()

    async def delete(self, entity):
        await self.db.delete(entity)
        try:
            await self.db.commit()
        except Exception:
            await self.db.rollback()
            raise

    async def get_setting(self, key):
        return (await self.db.execute(select(SiteSetting).where(SiteSetting.key == key))).scalar_one_or_none()

    async def save_setting(self, key, value):
        setting = await self.get_setting(key)
        if setting is None:
            setting = SiteSetting(key=key, value=value)
        else:
            setting.value = value
        return await self.save(setting)
