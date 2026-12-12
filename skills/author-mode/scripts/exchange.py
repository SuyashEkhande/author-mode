"""Offline exchange of author edits between dashboard and canonical book files."""
import hashlib
import json
import os
import re
import tempfile
import uuid
from contextlib import contextmanager
from pathlib import Path

IDENT = re.compile(r"[a-z][a-z0-9-]{0,79}\Z")


def expect(ok, message):
    if not ok:
        raise ValueError(message)


def project_id(root):
    marker = root / ".author-mode-id"
    if not marker.exists():
        try:
            with marker.open("x", encoding="utf-8") as handle:
                handle.write(str(uuid.uuid4()))
        except FileExistsError:
            pass
    return str(uuid.UUID(marker.read_text().strip()))


def json_text(value):
    return json.dumps(value, ensure_ascii=False, indent=2) + "\n"


def text(obj, key, empty=False):
    value = obj[key]
    expect(isinstance(value, str) and (empty or value.strip()), f"Invalid {key}")
    return value


def new_id(obj, key, ids):
    value = text(obj, key)
    expect(IDENT.fullmatch(value) and value not in ids, f"Duplicate or invalid record: {value}")
    ids.add(value)
    return value


@contextmanager
def editing_lock(root):
    # OS releases the lock if the sync process exits mid-import.
    with (root / ".author-mode-sync.lock").open("a+b") as lock:
        if os.name == "nt":
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def replay(manifest, contents, batches):
    chapters = {c["id"]: c for c in manifest["chapters"]}
    scenes = {s["id"]: s for c in chapters.values() for s in c["scenes"]}
    ids = set(chapters) | set(scenes) | {n["id"] for n in manifest["notes"]}
    receipts = manifest.setdefault("dashboard_receipts", [])
    for batch in batches:
        bid = str(uuid.UUID(batch["id"]))
        if bid in receipts:
            continue
        expect(isinstance(batch["ops"], list) and batch["ops"], "Empty edit batch")
        for op in batch["ops"]:
            kind = op["type"]
            if kind == "chapter":
                cid = new_id(op, "id", ids)
                sid = new_id(op, "scene", ids)
                name = f"manuscript/{sid}.txt"
                scene = dict(id=sid, title="Opening scene", file=name)
                c = dict(id=cid, title=text(op, "title"), scenes=[scene])
                manifest["chapters"].append(c)
                chapters[cid], scenes[sid], contents[name] = c, scene, text(op, "text", True)
            elif kind == "scene":
                chapter = chapters[op["chapter"]]
                sid = new_id(op, "id", ids)
                name = f"manuscript/{sid}.txt"
                scene = dict(id=sid, title=text(op, "title"), file=name)
                chapter["scenes"].append(scene)
                scenes[sid], contents[name] = scene, text(op, "text", True)
            elif kind == "prose":
                scene = scenes[op["id"]]
                old = contents[scene["file"]]
                digest = hashlib.sha256(old.encode()).hexdigest()
                expect(digest == op["before"], f'Conflict in scene "{scene["title"]}". Keep the handoff and reconcile both drafts.')
                contents[scene["file"]] = text(op, "text", True)
            elif kind == "rename":
                c = chapters[op["id"]]
                expect(c["title"] == op["before"], f'Chapter title changed: {c["id"]}')
                c["title"] = text(op, "title")
            elif kind == "record":
                ident = new_id(op, "id", ids)
                section = {"character": "Characters and world", "thread": "Blueprint", "request": "Author’s desk"}[op["kind"]]
                manifest["notes"].append(dict(id=ident, title=text(op, "title"), body=text(op, "body"),
                    section=section, kind=op["kind"], state="question" if op["kind"] == "request" else "intention", origin="Author · dashboard", evidence=[]))
            elif kind == "link":
                edge = {k: text(op, k) for k in ("from", "label", "to")}
                expect(edge["from"] in ids and edge["to"] in ids, "A connection endpoint no longer exists")
                if edge not in manifest["links"]:
                    manifest["links"].append(edge)
            else:
                raise ValueError(f"Unknown edit type: {kind}")
        receipts.append(bid)


def finish_transaction(root, journal, atomic_write):
    changes = json.loads(journal.read_text(encoding="utf-8"))
    for change in changes:
        dest = (root / change["path"]).resolve()
        expect(dest == root / "book.json" or dest.is_relative_to(root / "manuscript"), "Invalid transaction path")
        current = dest.read_text(encoding="utf-8") if dest.exists() else None
        expect(current in (change["before"], change["after"]), f"Concurrent file edit: {dest.name}. Originals and intended edits are in {journal}")
    for change in changes:
        dest = root / change["path"]
        current = dest.read_text(encoding="utf-8") if dest.exists() else None
        if current != change["after"]:
            expect(current == change["before"], f"Concurrent change in {dest.name}")
            atomic_write(dest, change["after"])
    history = root / ".author-mode-history"
    history.mkdir(exist_ok=True)
    os.replace(journal, history / (str(uuid.uuid4()) + ".json"))


def sync(root, source, load, atomic_write):
    with editing_lock(root):
        journal = root / ".author-mode-transaction.json"
        if journal.exists():
            finish_transaction(root, journal, atomic_write)
        files = [source] if source else sorted((root / ".author-mode-inbox").glob("*.json"))
        batches = []
        for file in files:
            doc = json.loads(file.read_text(encoding="utf-8"))
            expect(doc["format"] == "author-mode-edits/1" and doc["workspace"] == project_id(root),
                   f"Different book or unsupported handoff: {file.name}")
            expect(isinstance(doc["batches"], list), "Invalid dashboard batches")
            batches.extend(doc["batches"])
        current = load(root)
        contents = {s["file"]:s["text"] for c in current["chapters"] for s in c["scenes"]}
        before = contents.copy()
        original = (root / "book.json").read_text(encoding="utf-8")
        manifest = json.loads(original)
        pending = [b for b in batches if b["id"] not in manifest.get("dashboard_receipts", [])]
        if not pending:
            return 0
        replay(manifest, contents, pending)
        # Validate the entire future book, including graph and release invariants, before touching originals.
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp).resolve()
            (stage / "manuscript").mkdir()
            for name, prose in contents.items():
                rel = (root / name).resolve().relative_to(root)
                target = stage / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(prose, encoding="utf-8")
            (stage / "book.json").write_text(json_text(manifest), encoding="utf-8")
            load(stage)
        changes = [dict(path=name, before=before.get(name), after=value)
                   for name, value in contents.items() if before.get(name) != value]
        for item in changes:
            if item["before"] is None:
                expect(not (root / item["path"]).exists(), f'New scene filename already exists: {item["path"]}')
        changes.append(dict(path="book.json", before=original, after=json_text(manifest)))
        atomic_write(journal, json_text(changes))
        finish_transaction(root, journal, atomic_write)
        return len({b["id"] for b in pending})
