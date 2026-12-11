# Author-led Books

A Codex skill for the writer who wants to keep the pen. Bring a memory, a scene, a question or a pile of chapters. The skill helps interview, edit, remember, and prepare a book for publication. New workspaces begin empty.

[Explore the sample workspace](showcase/book.html) · [Read the craft library](author-led-books/references/craft.md) · [Publishing guide](author-led-books/references/publishing.md)

Download the sample HTML and open it in a browser to explore the offline reader. The showcase uses two short public-domain excerpts from Lewis Carroll. Each new book gets its own manuscript, planning records and visual outline.

![The sample book outline with scene and character connections](showcase/blueprint.png)

## Install

Copy the entire `author-led-books` folder into your Codex skills directory (normally `~/.codex/skills/`). If you already have a copy, back it up before replacing it. Start a new Codex chat in the folder where you want to write. Python 3.9+ runs the local tools using only the standard library. The image-generation and Humanizer integrations use the corresponding capabilities when available.

## Work with a book

- **Begin.** “Use $author-led-books. I have a few notes for a book. Interview me.”
- **Resume.** “Use $author-led-books with this book folder. Catch me up through the last scene and remind me what I left open.”
- **Develop.** “I know the next event. Help me compare where to reveal it.”
- **Revise.** “I moved a discovery two chapters later. Which later scenes depend on it?”
- **Publish.** “Prepare my Kindle and paperback packet for my chosen market. Show the margin, cover requirements and the proofing work.”
- **Launch.** “Study comparable books, identify a testable gap, and plan three excerpt reels with a way to measure sample visits.”

## What travels with the manuscript

A book folder holds plain text scene files and a JSON manifest. `book.html` brings them together as a scrolling or chapter-by-chapter reader with linked scene evidence, an outline, relationships, voice notes, a resume view and publishing decisions. It opens without a server. You can copy the entire folder to another computer.

Run `python3 author-led-books/scripts/book.py --help` for local commands. `check` verifies references, flags changed evidence, unlisted scenes and declared scene-order conflicts. Codex reviews the underlying prose for contradictions. `export` produces approved manuscript-only HTML or a reflowable text-only EPUB 3. Paperback interiors and full-wrap covers have their own typesetting and proofing workflow. [Workspace format and examples](author-led-books/references/workspace.md)

The sample is public. Keep your own projects in the ignored `books/` directory or a separate private workspace. The private reader contains all notes and spoilers.

## Verify the tools

Run `python3 -m unittest discover -s tests -v` from the repository root.
