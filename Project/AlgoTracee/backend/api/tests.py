from unittest.mock import patch
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient
from .models import Program
from .samples import SAMPLES
from .tracer import run_trace, detect_structure


class TracerTests(TestCase):
    def test_array_trace_and_explanation(self):
        result = run_trace("numbers = [1, 2]\nnumbers.insert(1, 5)\n")
        self.assertTrue(result["ok"])
        self.assertTrue(any("Line" in step["explanation"] for step in result["steps"]))
        self.assertIn("insert", result["operations"])

    def test_stack_trace(self):
        result = run_trace("stack = []\nstack.append(1)\nstack.pop()\n")
        self.assertTrue(result["ok"])
        self.assertEqual(result["structure"], "stack")
        self.assertGreater(result["operations"]["push"], 0)
        self.assertGreater(result["operations"]["pop"], 0)

    def test_queue_trace(self):
        result = run_trace("from collections import deque\nqueue = deque()\nqueue.append(1)\nqueue.popleft()\n")
        self.assertTrue(result["ok"])
        self.assertEqual(result["structure"], "queue")
        self.assertGreater(result["operations"]["dequeue"], 0)

    def test_linked_list_trace(self):
        code = "class Node:\n def __init__(self, x):\n  self.data=x\n  self.next=None\nhead=Node(1)\nhead.next=Node(2)\n"
        result = run_trace(code)
        self.assertTrue(result["ok"])
        self.assertEqual(result["structure"], "linkedlist")
        self.assertTrue(any(s["kind"] == "linkedlist" for step in result["steps"] for s in step["structures"]))

    def test_syntax_error_contract(self):
        result = run_trace("numbers = [1, 2\n")
        self.assertFalse(result["ok"])
        self.assertEqual(result["total_steps"], 0)
        self.assertIn("message", result["error"])
        self.assertIn("line", result["error"])
        self.assertIn("truncated", result)

    def test_runtime_error_contract(self):
        result = run_trace("x = 1 / 0\n")
        self.assertFalse(result["ok"])
        self.assertEqual(result["steps"], [])
        self.assertEqual(result["operations"]["other"], 0)

    def test_forbidden_import(self):
        result = run_trace("import os\n")
        self.assertFalse(result["ok"])
        self.assertIn("not allowed", result["error"]["message"])

    def test_forbidden_call(self):
        result = run_trace("open('somefile.txt')\n")
        self.assertFalse(result["ok"])

    def test_code_size_limit(self):
        result = run_trace("#" + ("x" * 20_000))
        self.assertFalse(result["ok"])
        self.assertIn("20 KB", result["error"]["message"])

    def test_finite_program_is_truncated_at_400_steps(self):
        result = run_trace("for i in range(250):\n    x = i\n")
        self.assertTrue(result["ok"])
        self.assertEqual(result["total_steps"], 400)
        self.assertTrue(result["truncated"])

    def test_infinite_loop_timeout(self):
        result = run_trace("while True:\n    value = 1\n")
        self.assertFalse(result["ok"])
        self.assertIn("5 seconds", result["error"]["message"])

    def test_changed_indexes_after_insert(self):
        result = run_trace("items = [1, 2]\nitems.insert(1, 9)\n")
        changed_steps = [step for step in result["steps"] if any(s["changed"] for s in step["structures"])]
        self.assertTrue(changed_steps)
        self.assertIn(1, changed_steps[-1]["structures"][0]["changed"])

    def test_linked_list_maximum_displayed_nodes(self):
        code = "class Node:\n def __init__(self, x):\n  self.data=x\n  self.next=None\nhead=Node(0)\ncurrent=head\nfor i in range(45):\n current.next=Node(i)\n current=current.next\nprint(head.data)\n"
        result = run_trace(code)
        self.assertTrue(result["ok"])
        for step in result["steps"]:
            for structure in step["structures"]:
                if structure["kind"] == "linkedlist":
                    self.assertLessEqual(len(structure["items"]), 40)

    def test_linked_list_cycle_protection(self):
        code = "class Node:\n def __init__(self, x):\n  self.data=x\n  self.next=None\na=Node(1)\nb=Node(2)\na.next=b\nb.next=a\nhead=a\nprint(head.data)\n"
        result = run_trace(code)
        self.assertTrue(result["ok"])
        self.assertTrue(any("<cycle>" in s["items"] for step in result["steps"] for s in step["structures"] if s["kind"] == "linkedlist"))

    def test_detect_structure(self):
        self.assertEqual(detect_structure("stack=[]\nstack.append(1)"), "stack")
        self.assertEqual(detect_structure("queue=[]\nqueue.pop(0)"), "queue")
        self.assertEqual(detect_structure("head = Node(1)\nhead.next = None"), "linkedlist")


class SampleTests(TestCase):
    def test_exactly_nine_samples_and_fields(self):
        self.assertEqual(len(SAMPLES), 9)
        for sample in SAMPLES:
            for field in ("id", "title", "structure", "description", "code"):
                self.assertIn(field, sample)

    def test_all_samples_trace_under_60_steps(self):
        for sample in SAMPLES:
            with self.subTest(sample=sample["id"]):
                result = run_trace(sample["code"])
                self.assertTrue(result["ok"], result.get("error"))
                self.assertLess(result["total_steps"], 60)


class APITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username="student1", email="one@example.com", password="password123")
        self.other = User.objects.create_user(username="student2", password="password123")
        self.token = Token.objects.create(user=self.user)

    def auth(self):
        self.client.credentials(HTTP_AUTHORIZATION="Token " + self.token.key)

    def test_health_and_samples_public(self):
        self.assertEqual(self.client.get("/api/health/").status_code, 200)
        response = self.client.get("/api/samples/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 9)

    def test_register_success(self):
        response = self.client.post("/api/auth/register/", {"username": "newuser", "email": "new@example.com", "password": "password123"})
        self.assertEqual(response.status_code, 201)
        self.assertIn("token", response.data)
        self.assertEqual(response.data["user"]["username"], "newuser")

    def test_register_invalid_fields(self):
        for payload in (
            {"username": "ab", "email": "a@example.com", "password": "password123"},
            {"username": "newuser", "email": "not-an-email", "password": "password123"},
            {"username": "newuser", "email": "a@example.com", "password": "short"},
        ):
            self.assertEqual(self.client.post("/api/auth/register/", payload).status_code, 400)

    def test_register_duplicate_username_case_insensitive(self):
        response = self.client.post("/api/auth/register/", {"username": "STUDENT1", "email": "two@example.com", "password": "password123"})
        self.assertEqual(response.status_code, 400)

    def test_login_success_and_failure(self):
        good = self.client.post("/api/auth/login/", {"username": "student1", "password": "password123"})
        bad = self.client.post("/api/auth/login/", {"username": "student1", "password": "wrong"})
        self.assertEqual(good.status_code, 200)
        self.assertIn("token", good.data)
        self.assertEqual(bad.status_code, 400)

    def test_me_requires_authentication(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.auth()
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "student1")

    def test_program_crud_and_ownership(self):
        self.auth()
        created = self.client.post("/api/programs/", {"title": "My Array", "code": "numbers = [1, 2]"}, format="json")
        self.assertEqual(created.status_code, 201)
        pk = created.data["id"]
        self.assertEqual(self.client.get("/api/programs/").status_code, 200)
        self.assertEqual(self.client.get(f"/api/programs/{pk}/").status_code, 200)
        updated = self.client.put(f"/api/programs/{pk}/", {"title": "Updated", "code": "stack = []", "notes": "ok"}, format="json")
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data["structure"], "stack")
        patched = self.client.patch(f"/api/programs/{pk}/", {"title": "Patched"}, format="json")
        self.assertEqual(patched.status_code, 200)
        self.assertEqual(self.client.delete(f"/api/programs/{pk}/").status_code, 204)

    def test_other_user_cannot_get_update_or_delete(self):
        program = Program.objects.create(owner=self.other, title="Private", code="x=1", structure="array")
        self.auth()
        self.assertEqual(self.client.get(f"/api/programs/{program.id}/").status_code, 404)
        self.assertEqual(self.client.patch(f"/api/programs/{program.id}/", {"title": "Changed"}, format="json").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/programs/{program.id}/").status_code, 404)

    def test_program_validation(self):
        self.auth()
        for payload in ({"title": " ", "code": "x=1"}, {"title": "Empty", "code": " "}, {"title": "Long", "code": "x" * 20_001}):
            self.assertEqual(self.client.post("/api/programs/", payload, format="json").status_code, 400)

    def test_python_upload(self):
        self.auth()
        upload = SimpleUploadedFile("hello.py", b"print('hello')", content_type="text/x-python")
        response = self.client.post("/api/programs/", {"title": "Upload", "file": upload}, format="multipart")
        self.assertEqual(response.status_code, 201)
        bad = SimpleUploadedFile("hello.txt", b"print('hello')")
        self.assertEqual(self.client.post("/api/programs/", {"title": "Bad", "file": bad}, format="multipart").status_code, 400)
        large = SimpleUploadedFile("large.py", b"#" + b"x" * 20_000)
        self.assertEqual(self.client.post("/api/programs/", {"title": "Large", "file": large}, format="multipart").status_code, 400)
        invalid_utf8 = SimpleUploadedFile("bad.py", b"\xff\xfe")
        self.assertEqual(self.client.post("/api/programs/", {"title": "Encoding", "file": invalid_utf8}, format="multipart").status_code, 400)

    def test_trace_endpoint_and_saved_program_trace(self):
        response = self.client.post("/api/trace/", {"code": "x = [1]\nx.append(2)"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["ok"])
        self.auth()
        program = Program.objects.create(owner=self.user, title="Trace", code="x=1", structure="array")
        self.assertEqual(self.client.post(f"/api/programs/{program.id}/trace/").status_code, 200)

    def test_ask_validation_and_rules_fallback(self):
        self.assertEqual(self.client.post("/api/ask/", {"question": " "}, format="json").status_code, 400)
        with patch("api.explain.ask_gemini", return_value=None):
            response = self.client.post("/api/ask/", {"question": "What is push?"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["source"], "rules")
        self.assertIn("Push", response.data["answer"])

    def test_gemini_failure_falls_back(self):
        with patch("api.explain.ask_gemini", side_effect=Exception("network")):
            response = self.client.post("/api/ask/", {"question": "What is a queue?"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["source"], "rules")
