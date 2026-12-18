"""HTTP-level integration tests with real SQLAlchemy queries on temporary SQLite.

No new runtime/test dependencies: unittest, sqlite3 and FastAPI's standard extras.
Production remains MySQL + AsyncSession; this adapter avoids requiring MySQL for tests.
"""
import asyncio
from copy import deepcopy
import os
import unittest
from unittest.mock import patch

os.environ.setdefault("SECRET_KEY", "local-test-only-not-a-deployment-secret-123456789")

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.main import app
from app.core.config import settings
from app.core.database import get_db
from app.core.security import create_access_token, get_password_hash
from app.models import Article, Base, Feedback, Occasion, Region, User
from app.seed import seed_catalogs, seed_demo_articles, seed_admin


class AsyncSessionAdapter:
    """Execute the production repositories against a synchronous SQLite session."""
    def __init__(self, session):
        self.session = session

    def add(self, value):
        self.session.add(value)

    async def execute(self, *args, **kwargs):
        return self.session.execute(*args, **kwargs)

    async def commit(self):
        self.session.commit()

    async def rollback(self):
        self.session.rollback()

    async def refresh(self, value):
        self.session.refresh(value)

    async def delete(self, value):
        self.session.delete(value)


class ContentAPITests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        @event.listens_for(self.engine, "connect")
        def foreign_keys(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")
        Base.metadata.create_all(self.engine)
        self.session = Session(self.engine, expire_on_commit=False)
        self.db = AsyncSessionAdapter(self.session)
        asyncio.run(seed_catalogs(self.db))
        self.admin = User(username="admin", email="admin@example.com", hashed_password=get_password_hash("test-password"), role="admin")
        self.user = User(username="visitor", email="visitor@example.com", hashed_password=get_password_hash("test-password"), role="user")
        self.session.add_all([self.admin, self.user])
        self.session.commit()
        self.admin_headers = {"Authorization": "Bearer " + create_access_token(str(self.admin.id))}
        self.user_headers = {"Authorization": "Bearer " + create_access_token(str(self.user.id))}
        async def override_db():
            yield self.db
        app.dependency_overrides[get_db] = override_db
        self.client = TestClient(app)
        self.payload = {
            "title": "Hướng dẫn cúng nhập trạch", "summary": "Bài kiểm thử, không phải nội dung thực hành.",
            "occasion_id": 3, "region_ids": [1, 3], "status": "published",
            "overview": "Nội dung tổng quan", "ritual_time": "Thời điểm tham khảo",
            "offerings": [{"name": "Hoa", "note": "Theo phong tục gia đình"}],
            "arrangement": "Cách bày", "procedure": "Trình tự", "prayer": "Văn khấn", "notes": "Lưu ý",
            "reference_sources": [{"title": "Nguồn minh họa kiểm thử", "url": "https://example.com/reference"}],
        }

    def tearDown(self):
        app.dependency_overrides.clear()
        self.client.close()
        self.session.close()
        self.engine.dispose()

    def create_article(self, **changes):
        payload = deepcopy(self.payload)
        payload.update(changes)
        response = self.client.post("/api/v1/admin/articles", json=payload, headers=self.admin_headers)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_catalogs_and_seed_are_idempotent(self):
        asyncio.run(seed_catalogs(self.db))
        self.assertEqual(len(self.client.get("/api/v1/occasions").json()), 6)
        self.assertEqual(len(self.client.get("/api/v1/regions").json()), 3)
        asyncio.run(seed_demo_articles(self.db))
        asyncio.run(seed_demo_articles(self.db))
        self.assertEqual(len(self.session.scalars(select(Article)).all()), 6)
        self.assertEqual(self.client.get("/api/v1/articles").json()["total"], 0)

    def test_admin_api_rejects_guest_and_normal_user(self):
        self.assertIn(self.client.post("/api/v1/admin/articles", json=self.payload).status_code, (401, 403))
        self.assertEqual(self.client.post("/api/v1/admin/articles", json=self.payload, headers=self.user_headers).status_code, 403)
        self.assertEqual(self.client.get("/api/v1/admin/feedback", headers=self.user_headers).status_code, 403)

    def test_create_read_filter_and_share(self):
        article = self.create_article()
        self.assertTrue(article["slug"].startswith("huong-dan-cung-nhap-trach-"))
        response = self.client.get("/api/v1/articles", params={"q": "NHẬP TRẠCH", "occasion_id": 3, "region_id": 3})
        self.assertEqual(response.json()["total"], 1)
        self.assertEqual(self.client.get("/api/v1/articles", params={"region_id": 2}).json()["total"], 0)
        detail = self.client.get(f"/api/v1/articles/by-slug/{article['slug']}")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()["offerings"][0]["name"], "Hoa")
        self.assertTrue(article["share_url"].endswith("/articles/" + article["slug"]))
        self.assertEqual(self.client.get("/api/v1/articles", params={"q": "%"}).json()["total"], 0)

    def test_update_keeps_stable_link_and_regions_replace(self):
        article = self.create_article()
        payload = deepcopy(self.payload)
        payload.update(title="Tiêu đề mới", region_ids=[2])
        response = self.client.put(f"/api/v1/admin/articles/{article['id']}", json=payload, headers=self.admin_headers)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["slug"], article["slug"])
        self.assertEqual([r["id"] for r in response.json()["regions"]], [2])
        self.assertEqual(self.client.get("/api/v1/articles", params={"region_id": 3}).json()["total"], 0)

    def test_hidden_article_is_not_exposed_anywhere_public(self):
        article = self.create_article()
        response = self.client.patch(f"/api/v1/admin/articles/{article['id']}/status", json={"status": "hidden"}, headers=self.admin_headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/api/v1/articles").json()["total"], 0)
        self.assertEqual(self.client.get(f"/api/v1/articles/{article['id']}").status_code, 404)
        self.assertEqual(self.client.get(f"/api/v1/articles/by-slug/{article['slug']}").status_code, 404)
        self.assertEqual(self.client.post(f"/api/v1/articles/{article['id']}/feedback", json={"content": "Góp ý"}).status_code, 404)
        self.assertEqual(self.client.get(f"/api/v1/admin/articles/{article['id']}", headers=self.admin_headers).status_code, 200)

    def test_publication_requires_complete_content_and_real_source_field(self):
        article = self.create_article(status="hidden", overview="", reference_sources=[])
        response = self.client.patch(f"/api/v1/admin/articles/{article['id']}/status", json={"status": "published"}, headers=self.admin_headers)
        self.assertEqual(response.status_code, 400)
        self.assertIn("reference_sources", response.json()["details"]["fields"])
        self.assertEqual(self.client.get(f"/api/v1/admin/articles/{article['id']}", headers=self.admin_headers).json()["status"], "hidden")

    def test_input_validation_and_empty_lists(self):
        for changes in ({"title": "   "}, {"region_ids": [1, 1]}, {"region_ids": []}, {"status": "oops"}, {"image_url": "javascript:alert(1)"}):
            payload = {**self.payload, **changes}
            self.assertEqual(self.client.post("/api/v1/admin/articles", json=payload, headers=self.admin_headers).status_code, 422)
        for changes in ({"occasion_id": 999}, {"region_ids": [999]}):
            self.assertEqual(self.client.post("/api/v1/admin/articles", json={**self.payload, **changes}, headers=self.admin_headers).status_code, 400)
        self.assertEqual(self.client.get("/api/v1/articles").json()["items"], [])
        self.assertEqual(self.client.get("/api/v1/articles", params={"page_size": 101}).status_code, 422)

    def test_feedback_workflow_and_privacy(self):
        article = self.create_article()
        url = f"/api/v1/articles/{article['id']}/feedback"
        response = self.client.post(url, json={"content": "  Xin bổ sung nguồn tham khảo.  ", "contact_email": "person@example.com"})
        self.assertEqual(response.status_code, 201, response.text)
        receipt = response.json()
        self.assertNotIn("contact_email", receipt)
        self.assertNotIn("content", receipt)
        self.assertEqual(receipt["status"], "pending")
        self.assertIn(self.client.get(f"/api/v1/admin/feedback/{receipt['id']}").status_code, (401, 403))
        items = self.client.get("/api/v1/admin/feedback?status=pending", headers=self.admin_headers).json()
        self.assertEqual(items["total"], 1)
        self.assertEqual(items["items"][0]["article_title"], article["title"])
        self.assertEqual(items["items"][0]["content"], "Xin bổ sung nguồn tham khảo.")
        endpoint = f"/api/v1/admin/feedback/{receipt['id']}/status"
        handled = self.client.patch(endpoint, json={"status": "handled"}, headers=self.admin_headers)
        self.assertEqual(handled.status_code, 200, handled.text)
        self.assertIsNotNone(handled.json()["handled_at"])
        self.assertEqual(self.client.get("/api/v1/admin/feedback?status=pending", headers=self.admin_headers).json()["total"], 0)
        reopened = self.client.patch(endpoint, json={"status": "pending"}, headers=self.admin_headers)
        self.assertIsNone(reopened.json()["handled_at"])

    def test_feedback_rejects_whitespace_and_accepts_no_email(self):
        article = self.create_article()
        url = f"/api/v1/articles/{article['id']}/feedback"
        self.assertEqual(self.client.post(url, json={"content": "  "}).status_code, 422)
        self.assertEqual(self.client.post(url, json={"content": "Góp ý", "contact_email": "invalid"}).status_code, 422)
        self.assertEqual(self.client.post(url, json={"content": "Góp ý", "contact_email": ""}).status_code, 201)
        self.assertEqual(self.client.patch("/api/v1/admin/feedback/999/status", json={"status": "handled"}, headers=self.admin_headers).status_code, 404)

    def test_single_admin_is_enforced_by_db_and_api(self):
        second = User(username="second", email="second@example.com", hashed_password="hash", role="admin")
        self.session.add(second)
        with self.assertRaises(IntegrityError):
            self.session.commit()
        self.session.rollback()
        endpoint = f"/api/v1/users/{self.user.id}"
        self.assertEqual(self.client.patch(endpoint, json={"role": "admin"}, headers=self.admin_headers).status_code, 403)
        self.assertEqual(self.client.patch(f"/api/v1/users/{self.admin.id}", json={"role": "user"}, headers=self.admin_headers).status_code, 403)
        self.assertEqual(self.client.delete(f"/api/v1/users/{self.admin.id}", headers=self.admin_headers).status_code, 403)

    def test_seed_admin_does_not_reset_existing_password(self):
        before = self.admin.hashed_password
        asyncio.run(seed_admin(self.db))
        self.assertEqual(self.admin.hashed_password, before)

    def test_seed_can_bootstrap_a_single_admin_from_environment(self):
        self.session.delete(self.admin)
        self.session.commit()
        with patch.object(settings, "ADMIN_USERNAME", "bootstrap"), patch.object(settings, "ADMIN_EMAIL", "bootstrap@example.com"), patch.object(settings, "ADMIN_PASSWORD", "bootstrap-password"):
            asyncio.run(seed_admin(self.db))
            asyncio.run(seed_admin(self.db))
        admins = self.session.scalars(select(User).where(User.role == "admin")).all()
        self.assertEqual(len(admins), 1)
        self.assertEqual(admins[0].username, "bootstrap")
        self.assertNotEqual(admins[0].hashed_password, "bootstrap-password")

    def test_rejected_update_does_not_change_previous_published_article(self):
        article = self.create_article()
        payload = {**self.payload, "title": "Must not be saved", "reference_sources": []}
        response = self.client.put(f"/api/v1/admin/articles/{article['id']}", json=payload, headers=self.admin_headers)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.get(f"/api/v1/articles/{article['id']}").json()["title"], article["title"])

    def test_pagination_order_and_status_filter(self):
        self.create_article(title="First")
        latest = self.create_article(title="Second")
        self.create_article(title="Draft", status="hidden")
        first_page = self.client.get("/api/v1/articles?page=1&page_size=1").json()
        self.assertEqual(first_page["total"], 2)
        self.assertEqual(len(first_page["items"]), 1)
        self.assertEqual(first_page["items"][0]["id"], latest["id"])
        self.assertEqual(self.client.get("/api/v1/articles?page=10&page_size=1").json()["items"], [])
        drafts = self.client.get("/api/v1/admin/articles?status=hidden", headers=self.admin_headers).json()
        self.assertEqual(drafts["total"], 1)

    def test_openapi_exposes_new_and_existing_routes(self):
        response = self.client.get("/openapi.json")
        self.assertEqual(response.status_code, 200, response.text)
        for route in ("/api/v1/articles", "/api/v1/admin/articles", "/api/v1/admin/feedback", "/api/v1/chat/sessions", "/api/v1/calendar/today"):
            self.assertIn(route, response.json()["paths"])

    def test_existing_login_registration_chat_and_calendar_still_work(self):
        registered = self.client.post("/api/v1/auth/register", json={"username": "new", "email": "new@example.com", "password": "test-password", "role": "admin"})
        self.assertEqual(registered.status_code, 201, registered.text)
        self.assertEqual(registered.json()["role"], "user")
        login = self.client.post("/api/v1/auth/login", json={"username": "new", "password": "test-password"})
        self.assertEqual(login.status_code, 200, login.text)
        headers = {"Authorization": "Bearer " + login.json()["access_token"]}
        session = self.client.post("/api/v1/chat/sessions", json={}, headers=headers)
        self.assertEqual(session.status_code, 201, session.text)
        sid = session.json()["id"]
        reply = self.client.post(f"/api/v1/chat/sessions/{sid}/messages", json={"content": "lễ vật"}, headers=headers)
        self.assertEqual(reply.status_code, 201, reply.text)
        self.assertEqual(reply.json()["sender"], "assistant")
        self.assertEqual(self.client.get(f"/api/v1/chat/sessions/{sid}/messages", headers=self.user_headers).status_code, 404)
        self.assertEqual(self.client.get("/api/v1/calendar/today").status_code, 200)
        self.assertEqual(self.client.get("/api/v1/calendar/month?year=2026&month=12").status_code, 200)


if __name__ == "__main__":
    unittest.main()
