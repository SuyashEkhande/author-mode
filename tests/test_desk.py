import http.client
import json
import sys
import tempfile
import threading
import time
import unittest
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "skills/author-mode/scripts"))
import book
import desk
import exchange


class WritingDesk(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = (Path(tmp.name) / "book").resolve()
        book.init(self.root)
        self.calls = []
        self.passage = "The last cup was warm."

        def respond(provider, passage, question):
            self.calls.append((provider, passage, question))
            return "The warm cup hints at a recent visitor."

        self.desk = desk.Desk(self.root, runner=respond)
        self.addCleanup(self.desk.server_close)
        self.addCleanup(self.desk.shutdown)
        threading.Thread(target=self.desk.serve_forever, daemon=True).start()
        batch = dict(id=str(uuid.uuid4()), ops=[dict(type="chapter", id="one", scene="cup",
                     title="Chapter one", text="🌊 " + self.passage)])
        self.edit = dict(format="author-mode-edits/1", workspace=exchange.project_id(self.root), batches=[batch])
        self.question = dict(id=str(uuid.uuid4()), chapter="one", scene="cup", agent="codex",
                             passage=self.passage, question="Who was here?", start=2)

    def call(self, path, data=None, **headers):
        connection = http.client.HTTPConnection("127.0.0.1", self.desk.server_port, timeout=3)
        try:
            connection.request("GET" if data is None else "POST", path,
                               body=json.dumps(data) if data is not None else None,
                               headers={"X-Author-Mode": self.desk.token, "Origin": self.desk.origin,
                                        "Content-Type": "application/json", **headers})
            response = connection.getresponse()
            return response.status, json.loads(response.read())
        finally:
            connection.close()

    def test_save_ask_retry_and_reopen(self):
        for _ in range(2):
            self.assertEqual(200, self.call("/api/save", self.edit)[0])
        self.assertEqual(1, len(book.load(self.root)["chapters"]))
        for _ in range(2):
            self.assertEqual(202, self.call("/api/ask", self.question)[0])
        for _ in range(75):
            notes = self.call("/api/feedback?chapter=one")[1]
            if notes and notes[0]["state"] == "done":
                break
            time.sleep(.02)
        self.assertEqual([("codex", self.passage, "Who was here?")], self.calls)
        with desk.Desk(self.root) as reopened:
            self.assertEqual(reopened.history("one")[0]["reply"], "The warm cup hints at a recent visitor.")
        self.assertEqual((self.root / "manuscript/cup.txt").read_text(), "🌊 " + self.passage)
        html = (self.root / "book.html").read_text()
        self.assertNotIn(self.desk.token, html)
        self.assertNotIn("The warm cup hints at a recent visitor.", html)

    def test_changed_passage_and_wrong_origin(self):
        self.assertEqual(403, self.call("/api/save", self.edit, Origin="null")[0])
        self.assertEqual(403, self.call("/api/feedback?chapter=one", **{"X-Author-Mode": ""})[0])
        self.assertEqual(200, self.call("/api/save", self.edit)[0])
        self.question["start"] = 0
        self.assertEqual(409, self.call("/api/ask", self.question)[0])
        self.assertEqual([], self.calls)
