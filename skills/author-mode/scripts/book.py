#!/usr/bin/env python3
"""Local book workspace and portable reader. Requires Python 3.9+."""
import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import time
import exchange
from html import escape
from pathlib import Path

from ebook import epub_bytes, paragraph_markup

TEMPLATE = Path(__file__).resolve().parents[1] / "assets" / "reader.html"
SECTIONS = ("Resume", "Blueprint", "Characters and world", "Author’s desk", "Voice", "Publishing")
STATES = ("draft evidence", "intention", "accepted", "question", "observation", "discarded")
ID = re.compile(r"[a-z][a-z0-9-]{0,79}\Z")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def string(data, key, blank=False):
    value = data[key]
    require(isinstance(value, str) and (blank or value.strip()), f"Expected text in {key}")
    return value


def rows(data, key):
    value = data[key]
    require(isinstance(value, list), f"Expected list in {key}")
    return value


def atomic_write(path, content):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
        temp = Path(output.name)
        try:
            output.write(content.encode("utf-8"))
            output.flush()
            os.fsync(output.fileno())
        except BaseException:
            temp.unlink(missing_ok=True)
            raise
    try:
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def init(root):
    # Claim a new folder exclusively, leaving existing author work untouched.
    root.mkdir(parents=True, exist_ok=False)
    (root / "manuscript").mkdir()
    data = dict(version=1, title="", author="", chapters=[], notes=[], links=[])
    atomic_write(root / "book.json", json.dumps(data, indent=2) + "\n")


def load(root):
    data = json.loads((root / "book.json").read_text(encoding="utf-8"))
    require(data["version"] == 1, "Unsupported workspace version")
    string(data, "title", blank=True)
    string(data, "author", blank=True)
    nodes, scenes, warnings = {}, {}, []
    paths = set()

    def register(row):
        ident = string(row, "id")
        require(ID.fullmatch(ident) and ident not in nodes, f"Invalid or duplicate ID: {ident}")
        nodes[ident] = string(row, "title")
        return ident

    for chapter in rows(data, "chapters"):
        register(chapter)
        for scene in rows(chapter, "scenes"):
            ident = register(scene)
            rel = string(scene, "file")
            path = (root / rel).resolve()
            require(path.is_relative_to((root / "manuscript").absolute()) and path.suffix == ".txt",
                    f"Scene must be a .txt file inside manuscript: {rel}")
            require(path not in paths, f"Repeated scene file: {rel}")
            paths.add(path)
            scene["text"] = path.read_text(encoding="utf-8")
            scene["digest"] = hashlib.sha256(scene["text"].encode()).hexdigest()
            scenes[ident] = scene
    manuscript = root / "manuscript"
    require(manuscript.is_dir() and manuscript.resolve() == manuscript.absolute(), "Expected a local manuscript directory")
    for orphan in sorted(manuscript.rglob("*.txt")):
        if orphan.resolve() not in paths:
            warnings.append(dict(message=f"Unlisted manuscript file: {orphan.relative_to(root)}", targets=[]))

    for note in rows(data, "notes"):
        ident = register(note)
        require(note["section"] in SECTIONS and note["state"] in STATES, f"Unknown section or state: {ident}")
        string(note, "body")
        string(note, "origin")
        refs = rows(note, "evidence")
        require(note["state"] != "draft evidence" or refs, f"Scene evidence needed: {ident}")
        for ref in refs:
            sid = string(ref, "scene")
            require(sid in scenes, f"Unknown evidence scene: {sid}")
            digest = string(ref, "digest")
            require(re.fullmatch("[0-9a-f]{64}", digest), f"Invalid evidence digest: {ident}")
            if scenes[sid]["digest"] != digest:
                warnings.append(dict(message=f"Reread {nodes[sid]} for “{nodes[ident]}”. The cited text changed.",
                                     targets=[sid, ident]))
    order = {sid: idx for idx, sid in enumerate(scenes)}
    for link in rows(data, "links"):
        a, b = string(link, "from"), string(link, "to")
        require(a in nodes and b in nodes, f"Unknown link endpoint: {a} → {b}")
        if string(link, "label") == "must precede":
            require(a in scenes and b in scenes, "Order constraints require two scenes")
            if order[a] >= order[b]:
                warnings.append(dict(message=f"Check order: {nodes[a]} must precede {nodes[b]}.",
                                     targets=[a, b]))
    data["warnings"] = warnings
    return data


def page(root, data):
    template = TEMPLATE.read_text(encoding="utf-8")
    template = template.replace("__WORKSPACE_CSS__", TEMPLATE.with_name("workspace.css").read_text(encoding="utf-8"))
    template = template.replace("__DASHBOARD_JS__", TEMPLATE.with_name("dashboard.js").read_text(encoding="utf-8"))
    template = template.replace("__EDITOR_JS__", TEMPLATE.with_name("editor.js").read_text(encoding="utf-8"))
    template = template.replace("__WRITER_JS__", TEMPLATE.with_name("writer.js").read_text(encoding="utf-8"))
    data["workspace_id"] = exchange.project_id(root)
    data["snapshot_at"] = time.time_ns() // 1_000_000
    payload = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    return template.replace("__BOOK_DATA__", payload)


def render(root, data):
    html = page(root, data)
    target = root / "book.html"
    if target.exists():
        require(target.read_bytes().startswith(b"<!doctype html><!-- author-led-books -->"),
                "book.html already exists and belongs to another document")
    atomic_write(root / "author-mode.snapshot.json", json.dumps(data, ensure_ascii=False))
    atomic_write(target, html)


def export(data, target, language):
    """Produce clean HTML for ebook conversion or print typesetting."""
    require(target.suffix.lower() in (".epub", ".html"), "Choose a new .epub or .html export file")
    require(data["title"] and data["author"], "Set the release title and byline first")
    chapters = data["chapters"]
    require(chapters and all(c["scenes"] for c in chapters), "Empty book or chapter")
    require(not data["warnings"], "Resolve workspace review items before release export")
    parts = ["<!doctype html><html><head><meta charset=utf-8><title>",
             escape(data["title"]), "</title></head><body><h1>", escape(data["title"]),
             "</h1><p>", escape(data["author"]), "</p>"]
    for chapter in chapters:
        parts.append(f'<h2>{escape(chapter["title"])}</h2>')
        for i, scene in enumerate(chapter["scenes"]):
            require(scene["text"].strip(), f'Empty scene: {scene["id"]}')
            require(scene.get("release_digest") == scene["digest"],
                    f'Current text needs release approval: {scene["id"]}')
            if i:
                parts.append("<hr>")
            parts.append(paragraph_markup(scene["text"], "<br>"))
    parts.append("</body></html>")
    if target.suffix.lower() == ".epub":
        require(language, "For EPUB supply --language with the manuscript language tag")
        content = epub_bytes(data, language)
    else:
        content = "\n".join(parts).encode("utf-8")
    # Install a finished file exclusively. Interrupted writes cannot leave a partial release.
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as output:
        temp = Path(output.name)
    try:
        temp.write_bytes(content)
        os.link(temp, target)
    finally:
        temp.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("init", "render", "check", "digests", "export", "sync", "open"))
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, help="new manuscript-only HTML or EPUB")
    parser.add_argument("--language", help="language tag for EPUB, e.g. en-IN")
    parser.add_argument("--changes", type=Path, help="dashboard edits JSON to import with sync")
    parser.add_argument("--port", type=int, default=0, help="local writing desk port")
    parser.add_argument("--no-browser", action="store_true", help="print the link without opening it")
    args = parser.parse_args()
    root = args.folder.resolve()
    if args.action == "open":
        from desk import serve
        serve(root, args.port, args.no_browser)
        return 0
    if args.action == "init":
        init(root)
    if args.action == "sync":
        count = exchange.sync(root, args.changes, load, atomic_write)
        print(f"Applied {count} dashboard edit batches.")
    data = load(root)
    if args.action in ("init", "render", "sync"):
        render(root, data)
        print(root / "book.html")
    elif args.action == "export":
        require(args.output, "Supply --output with a new filename")
        export(data, args.output, args.language)
        print(args.output)
    elif args.action == "digests":
        for chapter in data["chapters"]:
            for scene in chapter["scenes"]:
                print(scene["id"], scene["digest"])
    for warning in data["warnings"]:
        print(warning["message"], file=sys.stderr)
    if args.action == "check":
        if data["warnings"]:
            return 1
        print("Workspace checks passed.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, OSError, KeyError, TypeError) as exc:
        sys.exit(f"Book workspace: {exc}")
