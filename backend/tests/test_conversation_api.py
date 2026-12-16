import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

os.environ.setdefault("GOOGLE_API_KEY", "integration-test-only-key")

import google.genai
from fastapi.testclient import TestClient


class TestGoogleClient:
    def __init__(self, **kwargs):
        self.models = self

    def get(self, **kwargs):
        return SimpleNamespace(input_token_limit=200000, output_token_limit=8192)


with patch.object(google.genai, "Client", TestGoogleClient):
    from app.main import app

from app import database
from app.api import routes


def agent_result(answer: str) -> dict:
    return {
        "answer": answer,
        "sources": [],
        "activity": [{"status": "Test response", "tool": "test_agent"}],
        "structured_type": None,
        "structured_data": None,
    }


class ConversationAPITests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path_patch = patch.object(
            database, "DB_PATH", Path(self.temp_dir.name) / "api-test.db"
        )
        self.db_path_patch.start()
        self.client_context = TestClient(app)
        self.client = self.client_context.__enter__()
        self.agent_patch = patch.object(
            routes.learn_mate_agent, "run", new_callable=AsyncMock
        )
        self.agent_run = self.agent_patch.start()

    def tearDown(self):
        self.agent_patch.stop()
        self.client_context.__exit__(None, None, None)
        self.db_path_patch.stop()
        self.temp_dir.cleanup()

    def test_chat_uses_scoped_history_and_conversation_endpoints(self):
        first = self.client.post("/api/conversations", json={})
        self.assertEqual(first.status_code, 201)
        first_id = first.json()["id"]

        self.agent_run.side_effect = [agent_result("Transistor explanation."), agent_result("A transistor can switch a lamp.")]
        initial = self.client.post(
            "/api/chat",
            json={"message": "Explain transistors.", "conversation_id": first_id},
        )
        follow_up = self.client.post(
            "/api/chat",
            json={"message": "Give me an example.", "conversation_id": first_id},
        )
        self.assertEqual(initial.status_code, 200)
        self.assertEqual(follow_up.status_code, 200)
        self.assertEqual(follow_up.json()["conversation_id"], first_id)
        self.assertEqual(self.agent_run.call_args_list[0].args[2], [])
        self.assertEqual(
            self.agent_run.call_args_list[1].args[2],
            [
                {"role": "user", "content": "Explain transistors."},
                {"role": "assistant", "content": "Transistor explanation."},
            ],
        )

        second = self.client.post("/api/conversations", json={})
        second_id = second.json()["id"]
        self.agent_run.side_effect = None
        self.agent_run.return_value = agent_result("Separate conversation response.")
        separate = self.client.post(
            "/api/chat",
            json={"message": "Explain photosynthesis.", "conversation_id": second_id},
        )
        self.assertEqual(separate.status_code, 200)
        self.assertEqual(self.agent_run.call_args_list[2].args[2], [])

        restored = self.client.get(f"/api/conversations/{first_id}")
        self.assertEqual(restored.status_code, 200)
        self.assertEqual(restored.json()["title"], "Explain transistors.")
        self.assertEqual(len(restored.json()["messages"]), 4)
        self.assertEqual(self.client.get("/api/conversations").status_code, 200)

        deleted = self.client.delete(f"/api/conversations/{first_id}")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(self.client.get(f"/api/conversations/{first_id}").status_code, 404)

    def test_failed_agent_keeps_the_user_message_and_invalid_ids_are_rejected(self):
        conversation = self.client.post("/api/conversations", json={}).json()
        self.agent_run.side_effect = RuntimeError("simulated model failure")

        failed = self.client.post(
            "/api/chat",
            json={"message": "Keep this question.", "conversation_id": conversation["id"]},
        )
        self.assertEqual(failed.status_code, 503)
        restored = self.client.get(f"/api/conversations/{conversation['id']}").json()
        self.assertEqual([item["role"] for item in restored["messages"]], ["user"])
        self.assertEqual(
            self.client.post(
                "/api/chat", json={"message": "Invalid ID", "conversation_id": "not-a-uuid"}
            ).status_code,
            422,
        )
        missing_id = "99999999-9999-4999-8999-999999999999"
        self.assertEqual(
            self.client.post(
                "/api/chat", json={"message": "Missing conversation", "conversation_id": missing_id}
            ).status_code,
            404,
        )


if __name__ == "__main__":
    unittest.main()
