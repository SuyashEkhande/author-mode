#!/usr/bin/env python3
"""Surface exact phrase matches against a local collection of UTF-8 reference texts."""
import argparse
import re
from pathlib import Path


def words(text):
    return [(m.group().casefold().replace("’", "'"), m.start(), m.end())
            for m in re.finditer(r"[^\W_]+(?:['’][^\W_]+)*", text)]


def windows(tokens, size):
    values = [w for w, _, _ in tokens]
    for i in range(len(values) - size + 1):
        yield i, tuple(values[i:i + size])


def compare(manuscript, references, size):
    index = {}
    for path in references:
        for _, phrase in windows(words(path.read_text(encoding="utf-8")), size):
            index.setdefault(phrase, set()).add(path)
    for path in manuscript:
        text = path.read_text(encoding="utf-8")
        tokens = words(text)
        groups = {}
        for i, phrase in windows(tokens, size):
            for source in index.get(phrase, ()):
                spans = groups.setdefault(source, [])
                if spans and i < spans[-1][1]:
                    spans[-1][1] = i + size
                else:
                    spans.append([i, i + size])
        for source, spans in sorted(groups.items()):
            for start, end in spans:
                offset = tokens[start][1]
                line = text.count("\n", 0, offset) + 1
                yield f"{path}:{line} ↔ {source} · {end-start} words to review"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("book", type=Path)
    parser.add_argument("reference_folder", type=Path)
    parser.add_argument("--words", type=int, default=9)
    args = parser.parse_args()
    if args.words < 2:
        parser.error("--words must be at least 2")
    manuscript = sorted((args.book / "manuscript").rglob("*.txt"))
    refs = sorted(args.reference_folder.rglob("*.txt"))
    if not manuscript or not refs:
        parser.error("Supply a book with scene texts and a separate folder with reference .txt files")
    if {p.resolve() for p in manuscript} & {p.resolve() for p in refs}:
        parser.error("Keep reference texts separate from the manuscript")
    print(f"Checking {len(manuscript)} manuscript files against {len(refs)} references.")
    count = 0
    for match in compare(manuscript, refs, args.words):
        print(match)
        count += 1
    print(f"{count} passages for review.")


if __name__ == "__main__":
    main()
