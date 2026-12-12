import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
import uuid
from pathlib import Path

CLI = Path(__file__).resolve().parents[1] / "skills/author-mode/scripts/book.py"


class DashboardExchange(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "book"
        self.cli("init")
        self.workspace = (self.root / ".author-mode-id").read_text()
        self.inbox = self.root / ".author-mode-inbox"
        self.inbox.mkdir()

    def cli(self, command, *args, success=True):
        result = subprocess.run([sys.executable, CLI, command, self.root, *args], capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        return result

    def handoff(self, name, ops):
        batch = dict(id=str(uuid.uuid4()), ops=ops)
        path = self.inbox / name
        path.write_text(json.dumps(dict(format="author-mode-edits/1", workspace=self.workspace, batches=[batch])))
        return path

    def chapter(self):
        return dict(type="chapter", id="arrival", scene="door", title="Arrival", text="The door opened.")

    def test_inbox_merge_acknowledges_once_and_preserves_links(self):
        self.handoff("001.json", [
            self.chapter(),
            dict(type="record", id="lead", kind="character", title="Ria", body="Carries the keys."),
            dict(type="record", id="keys", kind="thread", title="Missing keys", body="One key is missing."),
            dict(type="record", id="q", kind="request", title="Check who knows", body="Can Ria know yet?"),
            {"type":"link", "from":"lead", "label":"appears in", "to":"door"},
            {"type":"link", "from":"keys", "label":"involves", "to":"lead"},
        ])
        self.cli("sync")
        snapshot = json.loads((self.root / "author-mode.snapshot.json").read_text())
        self.assertEqual(snapshot["workspace_id"], self.workspace)
        self.assertEqual(len(snapshot["links"]), 2)
        self.assertEqual(len(snapshot["dashboard_receipts"]), 1)
        self.assertEqual(snapshot["notes"][-1]["state"], "question")
        self.assertIn("Applied 0", self.cli("sync").stdout)

    def test_stale_scene_blocks_entire_batch_without_losing_either_draft(self):
        self.handoff("001.json", [self.chapter()])
        self.cli("sync")
        base = hashlib.sha256(b"The door opened.").hexdigest()
        self.handoff("002.json", [
            dict(type="rename", id="arrival", before="Arrival", title="A new title"),
            dict(type="prose", id="door", before=base, text="Browser revision."),
        ])
        (self.root / "manuscript/door.txt").write_text("Agent revision.")
        self.assertIn("Conflict", self.cli("sync", success=False).stderr)
        self.assertEqual((self.root / "manuscript/door.txt").read_text(), "Agent revision.")
        self.assertEqual(json.loads((self.root / "book.json").read_text())["chapters"][0]["title"], "Arrival")
        self.assertIn("Browser revision", (self.inbox / "002.json").read_text())

    def test_rejects_wrong_book_and_unsafe_ids(self):
        file = self.handoff("001.json", [self.chapter()])
        doc = json.loads(file.read_text())
        doc["workspace"] = str(uuid.uuid4())
        file.write_text(json.dumps(doc))
        self.assertIn("Different book", self.cli("sync", success=False).stderr)
        doc["workspace"] = self.workspace
        doc["batches"][0]["ops"][0]["scene"] = "../outside"
        file.write_text(json.dumps(doc))
        self.assertIn("Invalid".lower(), self.cli("sync", success=False).stderr.lower())
        self.assertFalse((self.root / "outside.txt").exists())
