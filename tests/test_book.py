import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / "skills/author-mode/scripts/book.py"


class BookWorkflow(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name) / "book"
        shutil.copytree(ROOT / "showcase", self.folder)
        self.manifest = self.folder / "book.json"
        self.data = json.loads(self.manifest.read_text(encoding="utf-8"))

    def run_cli(self, action, *args, success=True):
        result = subprocess.run([sys.executable, CLI, action, self.folder, *args],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        return result

    def save(self):
        self.manifest.write_text(json.dumps(self.data), encoding="utf-8")

    def test_init_and_repeat_preserves_work(self):
        self.folder = self.folder.parent / "empty"
        self.run_cli("init")
        self.assertEqual(json.loads((self.folder / "book.json").read_text())["chapters"], [])
        self.run_cli("init", success=False)
        self.run_cli("check")

    def test_revision_and_disclosure_order(self):
        self.data["links"].append({"from": "fall", "label": "must precede", "to": "wonder"})
        self.save()
        self.run_cli("check")
        self.data["chapters"].reverse()
        self.save()
        path = self.folder / "manuscript/fall.txt"
        path.write_text("Changed scene.\n", encoding="utf-8")
        result = self.run_cli("check", success=False)
        self.assertIn("Reread", result.stderr)
        self.assertIn("must precede", result.stderr)
        self.run_cli("render")

    def test_render_escapes_script_and_fails_safely_on_broken_links(self):
        self.data["title"] = 'A </script><i>title'
        self.save()
        self.run_cli("render")
        reader = (self.folder / "book.html").read_text(encoding="utf-8")
        self.assertNotIn(self.data["title"], reader)
        self.assertIn(r'\u003c/script>', reader)
        self.data["links"][0]["to"] = "missing-scene"
        self.save()
        self.run_cli("render", success=False)
        self.assertEqual(reader, (self.folder / "book.html").read_text(encoding="utf-8"))

    def test_rejects_escaped_and_unlisted_sources(self):
        (self.folder / "manuscript/lost.txt").write_text("Unlisted")
        self.assertIn("Unlisted", self.run_cli("check", success=False).stderr)
        self.data["chapters"][0]["scenes"][0]["file"] = "../outside.txt"
        self.save()
        self.run_cli("render", success=False)

    def test_approved_epub_and_html_contain_only_release_text(self):
        epub = self.folder.parent / "test.epub"
        html = self.folder.parent / "test.html"
        self.run_cli("export", "--output", epub, "--language", "en", success=False)
        self.assertFalse(epub.exists())
        for chapter in self.data["chapters"]:
            for scene in chapter["scenes"]:
                scene["release_digest"] = hashlib.sha256((self.folder / scene["file"]).read_text(
                    encoding="utf-8").encode()).hexdigest()
        self.save()
        self.run_cli("export", "--output", epub, "--language", "en")
        self.run_cli("export", "--output", html)
        with zipfile.ZipFile(epub) as z:
            self.assertEqual(z.namelist()[0], "mimetype")
            self.assertEqual(z.getinfo("mimetype").compress_type, zipfile.ZIP_STORED)
            self.assertEqual(z.read("mimetype"), b"application/epub+zip")
            for name in z.namelist()[1:]:
                ET.fromstring(z.read(name))
            self.assertIn(b"chapter-2.xhtml", z.read("EPUB/toc.xhtml"))
            self.assertIn(b"down went Alice", z.read("EPUB/chapter-1.xhtml"))
            self.assertNotIn(b"Showcase editor", b"".join(z.read(n) for n in z.namelist()))
        self.assertNotIn("Showcase editor", html.read_text())
        self.run_cli("export", "--output", html, success=False)
        (self.folder / "manuscript/fall.txt").write_text("Unapproved change")
        self.run_cli("export", "--output", self.folder.parent / "revised.html", success=False)

    def test_private_passage_comparison(self):
        ref = self.folder.parent / "references"
        ref.mkdir()
        (ref / "source.txt").write_text("AFTER IT, never once considering how in the WORLD she was to get out again.")
        result = subprocess.run([sys.executable, CLI.with_name("overlap.py"), self.folder, ref],
                                check=True, capture_output=True, text=True)
        self.assertIn("fall.txt:1", result.stdout)
        self.assertIn("1 passages for review", result.stdout)
