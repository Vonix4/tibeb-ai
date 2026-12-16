import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import database
from app.services import conversation_context as context


class ConversationContextTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path_patch = patch.object(
            database, "DB_PATH", Path(self.temp_dir.name) / "test.db"
        )
        self.db_path_patch.start()
        database.init_database()

    def tearDown(self):
        self.db_path_patch.stop()
        self.temp_dir.cleanup()

    def test_first_user_message_sets_title_and_persists_chronological_messages(self):
        conversation = context.create_conversation()
        context.save_message(conversation["id"], "user", "  Explain   transistors. ")
        context.save_message(conversation["id"], "assistant", "A transistor is a semiconductor device.")

        restored = context.get_conversation(conversation["id"])
        self.assertEqual(restored["title"], "Explain transistors.")
        self.assertEqual([message["role"] for message in restored["messages"]], ["user", "assistant"])
        self.assertNotEqual(restored["updated_at"], conversation["created_at"])

    def test_recent_history_is_bounded_and_conversation_scoped(self):
        first = context.create_conversation()
        second = context.create_conversation()
        with patch.dict(os.environ, {"CONVERSATION_HISTORY_LIMIT": "2"}):
            context.save_message(first["id"], "user", "First")
            context.save_message(first["id"], "assistant", "Second")
            context.save_message(first["id"], "user", "Third")
            context.save_message(second["id"], "user", "Other conversation")

            history = context.recent_history(first["id"])

        self.assertEqual([message["content"] for message in history], ["Second", "Third"])
        self.assertNotIn("Other conversation", [message["content"] for message in history])

    def test_delete_removes_conversation_and_cascades_messages(self):
        conversation = context.create_conversation()
        context.save_message(conversation["id"], "user", "Remember this")

        self.assertTrue(context.delete_conversation(conversation["id"]))
        self.assertIsNone(context.get_conversation(conversation["id"]))
        with database.db_session() as db:
            count = db.execute(
                "SELECT COUNT(*) FROM messages WHERE conversation_id = ?",
                (conversation["id"],),
            ).fetchone()[0]
        self.assertEqual(count, 0)

    def test_title_uses_a_safe_fallback_and_truncates(self):
        self.assertEqual(context.title_from_message("   "), "New conversation")
        self.assertLessEqual(len(context.title_from_message("word " * 40)), context.MAX_TITLE_LENGTH)

    def test_agent_request_keeps_history_separate_from_current_request(self):
        formatted = context.format_agent_request(
            "Give me an example.",
            [
                {"role": "user", "content": "Explain transistors."},
                {"role": "assistant", "content": "A transistor controls electrical current."},
            ],
        )
        self.assertIn("User: Explain transistors.", formatted)
        self.assertIn("Assistant: A transistor controls electrical current.", formatted)
        self.assertTrue(formatted.endswith("Current user request:\nGive me an example."))


if __name__ == "__main__":
    unittest.main()
