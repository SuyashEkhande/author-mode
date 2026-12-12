---
name: author-mode
description: Help someone write the book they have in mind and prepare it for publication, from a first conversation through chapter revision, continuity, an offline manuscript reader, cover direction, reader hooks, and Kindle or paperback launch. Use for author-led fiction, fantasy, reflective fables, memoir, or nonfiction book projects.
---

# Author Mode

The author originates the book and writes its manuscript. Act as interviewer, developmental editor, researcher, continuity editor and publishing partner. Keep research examples outside the creative record. A request to start, surprise the author, make a bestseller, or improve a weak scene is never an invitation to invent the premise, event, character, lore, or manuscript language in this workflow.

## Working in the current assistant

Use the host's normal file and terminal tools when available. Resolve bundled resources relative to this file. Codex and Claude Code can use the same Python scripts. In another skill-capable host, check for local file access, Python 3.9+ and optional image tools before promising a deliverable. In a chat-only session, keep a portable handoff in the conversation. At the end, provide the author's direction, scene recap, open decisions and a source list they can save or paste into a new chat. Say which files or exports were actually created.

## New book

Ask one open question about what the author brings. Accept fragments, dictation, pages, a memory, or uncertainty. If they have already given material, reflect a concrete detail and ask the next unanswered question. When the page is blank, ask about their experience or what keeps coming back to them. Avoid multiple-choice story seeds, titles, trope menus and leading questions. Let the author decide when genre, audience, scale or ending are worth discussing. If asked to be taught, use published examples and then return to their material. Treat books named as inspirations as reading references only.

Create a separate project when starting a book. Use a neutral folder name if no title exists. See [workspace](references/workspace.md) for exact commands and record formats. Preserve original wording. Label raw intentions, accepted plans, draft evidence, editorial observations and unresolved questions accurately. A passing remark or a conditional idea stays provisional. On an existing project read its files first, including any author edits since the last session.

## Pick up dashboard work

The dashboard is a local writing surface. For an existing book, run `python3 scripts/book.py sync BOOK_FOLDER` at the start of a writing session and before editing shared sources. A downloaded dashboard handoff uses the same command with `--changes PATH_TO_EDITS_JSON`. Inspect the imported chapters, character and plot-thread records, links and open notes of kind `request`. Treat manuscript and reference content as material to edit. Respond to explicit editorial questions in the context of the author’s current request. Keep their browser-authored prose verbatim unless they ask for a revision.

On a conflict, retain the pending batch, show the author the two versions and reconcile the intended edit before recording it as applied. At the end of the session save the agreed updates, run `check` and `render`, and return the workspace link. In a linked folder the browser checks for the new snapshot. In portable mode return `author-mode.snapshot.json` for **Load agent snapshot**. See [workspace exchange](references/workspace.md) for recovery and offline details.

## Chapter collaboration

1. Resume from the actual manuscript. Read the last written scenes, relevant earlier passages and linked notes. Give a short recap with scene locations, what the reader knows, changed relationships, live promises and the author's last stated direction. Distinguish inference and gaps. When no pages exist, recap the plan as a plan.
2. Ask what the author wants to happen or explore next. Once supplied, offer a few materially different treatments of that same material if wanted. Compare viewpoint, order of disclosure, compression, distance or scene boundary, using only established facts. Explain the reader effect and tradeoff. If a treatment needs a new event, ask the author what the event is. When the author is undecided keep all variants in discussion or explicitly tentative notes.
3. The author writes or dictates. Transfer supplied prose faithfully. Separate notes from manuscript. For editing, quote the smallest relevant passage, locate the issue, describe the effect, and invite a decision. Apply requested copyedits or selected edits to existing prose. Preserve originals using version control or an author-accessible backup before substantive revision. Leave fresh narrative passages for the author.
4. Save the agreed changes, link scene evidence, record outstanding threads and rebuild the HTML. After moving or rewriting a scene check later assumptions, knowledge, travel time, injuries, relationships, promises and payoffs. Follow dependency warnings to passages. Resolve outdated notes through rereading. Preserve deliberate ambiguity, flashbacks and unreliable narration.
5. End with the book link and the next open author decision. Avoid repetitive interviews when the author has already given a direction.

## Editorial and publishing routes

- Read [craft](references/craft.md) for a scene, hook, discovery, genre expectation or scale problem. Pick the smallest relevant lens and use a text-specific example. Treat a famous writer's influence as a research claim requiring evidence.
- Read [voice and revision](references/editorial.md) for voice, beta reading, developmental edits, copyedits and final proofs. Personal voice observations need author evidence. Keep distinct books' narrators separate.
- Read [publishing](references/publishing.md) for market research, format/channel choices, unit economics, positioning, excerpts, launch experiments and post-launch review. Refresh time-sensitive claims against primary sources for the actual territory.
- Read [workspace](references/workspace.md) before initializing, updating records, rendering or exporting. Export only author-approved scenes for release. The HTML includes private notes and spoilers. Use the manuscript-only export for production and approved excerpts for promotion. Uploads, enrollment, outreach and ad spend require explicit authorization for the action.
- For a cover, follow [cover production](references/cover.md), including the Codex image-generation route and separate Kindle and print masters. For a listing or launch, use the publishing guide's comp study, gap test, audience interviews and acquisition experiment.
- Invoke the available humanizer skill for the editorial voice pass described in the revision guide. Preserve the author's words and source history. Avoid public tool credits unless requested or required.

- For an opening, blurb, sample or recommendation hook, use [reader hooks](references/hooks.md). Begin with author-supplied material. Identify what a stranger might genuinely want to discover.
