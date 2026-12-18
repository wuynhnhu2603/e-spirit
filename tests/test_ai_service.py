import os
import unittest
from unittest.mock import patch

os.environ.setdefault("SECRET_KEY", "local-test-only-not-a-deployment-secret-123456789")

from app.services.ai_service import AIService


class AIServiceTests(unittest.TestCase):
    def test_system_instruction_limits_answers_to_website_scope(self):
        with patch("app.services.ai_service.settings.GEMINI_API_KEY", ""):
            service = AIService()

        instruction = service._build_system_instruction()
        self.assertIn("Chỉ hỗ trợ nội dung và chức năng của website E-Spirit", instruction)
        self.assertIn("lịch sự từ chối", instruction)

    def test_mock_reply_refuses_unrelated_questions(self):
        reply = AIService._mock_reply("How do I write a Python web scraper?")
        self.assertIn("chỉ hỗ trợ", reply)
        self.assertIn("website", reply)

    def test_mock_reply_still_answers_supported_ritual_questions(self):
        reply = AIService._mock_reply("Cần lễ vật gì cho mâm cúng?")
        self.assertIn("Lễ vật cơ bản", reply)
        self.assertNotIn("chỉ hỗ trợ", reply)


if __name__ == "__main__":
    unittest.main()
