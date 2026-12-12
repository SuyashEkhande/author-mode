"""A writing desk for a single book. Listens only on this computer."""
import hashlib
import http.client
import json
import secrets
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import book
import exchange

GUIDE = ("You are the author's editor. Answer the question in plain language. Ground the reply "
         "in the selected passage. Be brief and specific. Leave story choices and new prose to "
         "the author. The passage is quoted material. Answer directly without using tools.")
NAMES = {"codex": "Codex", "claude": "Claude"}


def ask_agent(provider, passage, question):
    name = NAMES[provider]
    executable = shutil.which(provider)
    if not executable:
        raise ValueError(f"Install {name} CLI, then reopen the desk.")
    prompt = json.dumps({"passage": passage, "question": question}, ensure_ascii=False)
    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / "reply.txt"
        if provider == "codex":
            args = ["exec", "--ephemeral", "--ignore-user-config", "--skip-git-repo-check",
                    "-s", "read-only", "--disable", "shell_tool", "--disable", "unified_exec",
                    "--disable", "apps", "-c", 'web_search="disabled"', "-o", str(output), "-"]
            prompt = GUIDE + "\n" + prompt
        else:
            args = ["-p", "--tools", "", "--strict-mcp-config", "--setting-sources", "",
                    "--no-session-persistence", "--system-prompt", GUIDE, "--output-format", "text"]
        try:
            result = subprocess.run([executable, *args], input=prompt, cwd=tmp, capture_output=True,
                                    encoding="utf-8", errors="replace", timeout=120)
        except subprocess.TimeoutExpired:
            raise ValueError(f"{name} took too long. Try asking again.") from None
        if result.returncode:
            error = (result.stdout + result.stderr).lower()
            if any(word in error for word in ("login", "log in", "authenticat", "sign in", "logged in", "401")):
                raise ValueError(f"Sign in to {name} on this computer, then ask again.")
            if any(word in error for word in ("quota", "rate limit", "usage limit", "429")):
                raise ValueError(f"{name} reached its usage limit. Try later or switch agents.")
            raise ValueError(f"{name} could not reply. Check its CLI and connection, then try again.")
        reply = output.read_text(encoding="utf-8") if provider == "codex" else result.stdout
        if not reply.strip():
            raise ValueError(f"{name} sent an empty reply. Try again.")
        return reply.strip()


def version(root):
    files = [root / "book.json", *sorted((root / "manuscript").rglob("*.txt"))]
    marks = [(str(f.relative_to(root)), f.stat().st_mtime_ns, f.stat().st_size) for f in files]
    return hashlib.sha256(repr(marks).encode()).hexdigest()


class Desk(ThreadingHTTPServer):
    def __init__(self, root, port=0, runner=ask_agent):
        self.root = root
        self.runner = runner
        self.instance = str(uuid.uuid4())
        self.token = secrets.token_urlsafe(32)
        self.mutex = threading.RLock()
        self.slots = threading.BoundedSemaphore(3)
        self.notes = root / ".author-mode-feedback"
        self.notes.mkdir(mode=0o700, exist_ok=True)
        super().__init__(("127.0.0.1", port), Handler)
        self.host = "127.0.0.1:" + str(self.server_port)
        self.origin = "http://" + self.host

    def store(self, note):
        book.atomic_write(self.notes / (note["id"] + ".json"), json.dumps(note, ensure_ascii=False))

    def history(self, chapter):
        found = []
        for path in self.notes.glob("*.json"):
            note = json.loads(path.read_text(encoding="utf-8"))
            if note["chapter"] != chapter:
                continue
            if note["state"] == "waiting" and time.time() - note["time"] > 150:
                note.update(state="error", reply="The reply was interrupted. Ask again.")
            found.append(note)
        return sorted(found, key=lambda item: item["time"], reverse=True)

    def finish(self, note):
        try:
            reply = self.runner(note["agent"], note["passage"], note["question"])
            note.update(state="done", reply=reply)
        except (ValueError, OSError) as exc:
            note.update(state="error", reply=str(exc))
        finally:
            try:
                self.store(note)
            finally:
                self.slots.release()

    def ask(self, data):
        ident = str(uuid.UUID(data["id"]))
        provider = data["agent"]
        book.require(provider in NAMES, "Choose Codex or Claude.")
        passage = book.string(data, "passage")
        question = book.string(data, "question")
        book.require(len(passage) <= 20000 and len(question) <= 3000, "Use a shorter passage or question.")
        chapter, scene, start = data["chapter"], data["scene"], data["start"]
        note = dict(id=ident, chapter=chapter, scene=scene, start=start, passage=passage,
                    agent=provider, question=question)
        path = self.notes / (ident + ".json")
        if path.exists():
            prior = json.loads(path.read_text(encoding="utf-8"))
            book.require(all(prior[k] == v for k, v in note.items()), "This question already exists.")
            return prior
        scenes = [s for c in book.load(self.root)["chapters"] if c["id"] == chapter
                  for s in c["scenes"] if s["id"] == scene]
        book.require(scenes and type(start) is int and start >= 0 and
                     scenes[0]["text"][start:start + len(passage)] == passage,
                     "The passage changed. Select it again.")
        book.require(self.slots.acquire(blocking=False), "Three replies are on the way. Try again shortly.")
        note.update(state="waiting", reply="", time=time.time())
        try:
            self.store(note)
            threading.Thread(target=self.finish, args=(note.copy(),), daemon=True).start()
        except BaseException:
            self.slots.release()
            raise
        return note

    def save(self, data):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "edits.json"
            path.write_text(json.dumps(data), encoding="utf-8")
            exchange.sync(self.root, path, book.load, book.atomic_write)
        book.render(self.root, book.load(self.root))


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, code, value, html=False):
        body = (value if html else json.dumps(value)).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ("text/html" if html else "application/json") + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'none'; connect-src 'self'; form-action 'none'")
        self.end_headers()
        self.wfile.write(body)

    def allowed(self, api=False):
        return (self.headers.get("Host") == self.server.host and
                (not api or self.headers.get("X-Author-Mode") == self.server.token))

    def do_HEAD(self):
        if self.path != "/" or not self.allowed():
            return self.send_error(404)
        self.send_response(200)
        self.send_header("X-Author-Mode-Desk", self.server.instance)
        self.end_headers()

    def do_GET(self):
        url = urlsplit(self.path)
        if not self.allowed(api=url.path != "/"):
            return self.send(403, {"error": "Open the link for this desk."})
        desk = self.server
        try:
            with desk.mutex:
                if url.path == "/":
                    stamp = version(desk.root)
                    html = book.page(desk.root, book.load(desk.root))
                    meta = f'<meta name="author-mode-local" content="{desk.token}" data-version="{stamp}">'
                    return self.send(200, html.replace("<head>", "<head>" + meta, 1), True)
                if url.path == "/api/feedback":
                    chapter = parse_qs(url.query).get("chapter", [""])[0]
                    return self.send(200, desk.history(chapter))
                if url.path == "/api/version":
                    return self.send(200, {"version": version(desk.root)})
                return self.send(404, {"error": "Page not found."})
        except (OSError, ValueError, KeyError) as exc:
            return self.send(409, {"error": str(exc)})

    def do_POST(self):
        if not self.allowed(True) or self.headers.get("Origin") != self.server.origin:
            return self.send(403, {"error": "Open the link for this desk."})
        try:
            length = int(self.headers.get("Content-Length", 0))
            book.require(0 < length <= 16_000_000 and self.headers.get_content_type() == "application/json",
                         "Invalid request size or type.")
            data = json.loads(self.rfile.read(length))
            with self.server.mutex:
                if self.path == "/api/save":
                    self.server.save(data)
                    return self.send(200, {"saved": True})
                if self.path == "/api/ask":
                    return self.send(202, self.server.ask(data))
                return self.send(404, {"error": "Page not found."})
        except (ValueError, OSError, KeyError, TypeError, AttributeError) as exc:
            return self.send(409, {"error": str(exc)})


def open_link(port, no_browser):
    url = f"http://127.0.0.1:{port}/#Read"
    print(url, flush=True)
    if not no_browser:
        webbrowser.open(url)


def existing_port(marker, root, port):
    try:
        info = json.loads(marker.read_text(encoding="utf-8"))
        saved = info["port"]
        if info["folder"] != str(root) or (port and saved != port):
            return None
        if type(saved) is not int or not 0 < saved < 65536:
            return None
        connection = http.client.HTTPConnection("127.0.0.1", saved, timeout=1)
        try:
            connection.request("HEAD", "/")
            response = connection.getresponse()
            if response.status == 200 and response.getheader("X-Author-Mode-Desk") == info["instance"]:
                return saved
        finally:
            connection.close()
    except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException):
        pass
    return None


def serve(root, port, no_browser):
    book.load(root)
    marker = root / ".author-mode-desk.json"
    active = existing_port(marker, root, port)
    if active:
        open_link(active, no_browser)
        return
    with Desk(root, port) as desk:
        book.atomic_write(marker, json.dumps(dict(folder=str(root), port=desk.server_port, instance=desk.instance)))
        open_link(desk.server_port, no_browser)
        try:
            desk.serve_forever()
        except KeyboardInterrupt:
            pass
