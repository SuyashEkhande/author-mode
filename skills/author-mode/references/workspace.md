# The book folder

Run the bundled script with Python 3.9 or later. Resolve its path relative to this skill's SKILL.md. Use an absolute book path outside the installed skill and the public showcase. Keep the book in a folder you trust.

    python3 scripts/book.py init "/path/to/new/book"
    python3 scripts/book.py open "/path/to/book"
    python3 scripts/book.py render "/path/to/book"
    python3 scripts/book.py check "/path/to/book"
    python3 scripts/book.py digests "/path/to/book"
    python3 scripts/book.py export "/path/to/book" --output "/path/to/release-v1.html"

    python3 scripts/book.py export "/path/to/book" --output "/path/to/book-v1.epub" --language en-IN

Init creates a fresh directory, book.json, an empty manuscript directory and book.html. For existing books use render. Keep book.json and the UTF-8 scene files together. Open book.html with a browser, with JavaScript enabled, offline. The HTML is an editable local dashboard. Use New chapter, Edit chapter, Add character, Add plot thread and Connect records. A browser save updates a device-local overlay, including charts and the story map. Agent exchange merges these edits back into the canonical sources. A copied HTML includes the full manuscript, notes and spoilers. Export creates a separate manuscript-only HTML for typesetting or a text-only EPUB 3 with a linked contents page for Kindle preview. Supply the actual manuscript language. Upload the front cover separately on KDP.

## The local writing desk

Use chat for the writing session. When the author asks for the dashboard, reuse its link or start `open BOOK_FOLDER --no-browser` in a background process and give them the printed link. For a dashboard request, change the link’s fragment to `#Overview` so it opens on the whole book. Edits save to the manuscript as you type. A separate agent session can read the same files. If both edit the same passage at once, the desk keeps the unsaved draft open and offers a copy.

Select words in a chapter and ask a question. The desk starts a fresh Codex or Claude CLI request using your local sign-in and plan. It sends the selected passage and question. You can keep writing while it answers. Open the chapter again to see past replies. **Find passage** jumps to the words if they can still be found. Replies are stored in `.author-mode-feedback/` in the book folder. They stay out of the reader, snapshot and book export. Reopen the desk after installing a CLI if needed.

## Offline copies and older dashboard edits

- **Connected folder.** From the dashboard open Agent exchange → Connect book folder and pick the directory containing this book’s book.json. In supported browsers each saved batch is written to .author-mode-inbox. The active tab checks author-mode.snapshot.json for new agent renders, deferring refresh while an editor is open. Folder selection requires local permission. Clearing site data removes browser-only edits, so send or download a handoff first.
- **Portable handoff.** Download edits and give the JSON to Codex or Claude in the same book project. Run `python3 scripts/book.py sync BOOK_FOLDER --changes EDITS_FILE`. Give the returned author-mode.snapshot.json to the dashboard using Load agent snapshot. A snapshot contains manuscript and notes, so share it privately. The public showcase is a separate book with its own ID.
- **Agent session.** Without a downloaded handoff run `python3 scripts/book.py sync BOOK_FOLDER` to process the connected inbox. The offline HTML uses a file handoff. Prepare agent question records the author's editorial question and an optional related scene. Bring the provided prompt to the agent session. Discuss the question, update the relevant notes, and render. Running sync again safely skips acknowledged batches.
- **Recovery.** Keep .author-mode-id with the book when moving it. Reading order and search are derived from the effective chapters and links. Scene edits are checked against the base digest, and chapter titles against the prior value. Conflicts stop the import before writing planned changes. An interrupted transaction keeps recorded old and new values and can resume on retry. Completed changes retain a local recovery copy in .author-mode-history. After resolving a conflict with the author, build a reconciled copy of the handoff with the corrected base and agreed contents, preserving its batch ID. Import it explicitly, then refresh the browser. Never mark a batch received just to silence a conflict.

## Dashboard

Open Overview to inspect chapter lengths, scene approvals, unresolved editorial questions and registered continuity alerts. Select a chart bar to open a chapter. A heatmap cell counts distinct notes of that editorial area citing at least one scene in that chapter. Select the count to inspect the notes, then follow their citations into the manuscript. Search scans titles, scene text and note bodies. The reference library collects source URLs found in notes as well as scene citations.

A draft word target is optional and lives in browser storage for the current workspace path on that device. The manuscript, notes and approvals live in the book folder. Browser storage restrictions may prevent a target from being saved. Re-render an existing project to upgrade its dashboard while keeping its source manifest.

## Source model, version 1

The empty manifest has version (1), title, author, chapters, notes and links. Empty title and author are valid during writing. Each chapter has id, title and an ordered scenes list. Each scene has id, a working title, and file (a relative .txt path inside manuscript). UTF-8 plain text supports dialogue, line and paragraph breaks. Working scene titles are navigation labels, omitted from the release. For books with illustrations, footnotes, verse-specific layout or rich typography, retain original assets and formatting separately, then integrate them during production. Keep original input documents when importing and verify the text against them.

Use unique stable lowercase IDs starting with a letter, with hyphens and digits allowed. Order in chapters and scenes is reading order. Link to scene IDs regardless of chapter moves. Example structure below uses neutral field descriptions. Supply real facts from the author when populating a project.

    {"id":"ch-one","title":"Chapter one","scenes":[
      {"id":"opening","title":"Opening scene","file":"manuscript/opening.txt"}
    ]}

A note has id, section, state, origin, title, body and evidence. Use the section names exactly: Resume, Blueprint, Characters and world, Author’s desk, Voice, Publishing. States are draft evidence, intention, accepted, question, observation, discarded. Origin is free text such as “Author, planning conversation 12 December” or “Editorial observation on opening”. Notes can describe world rules, thread payoffs, decision history, scene recaps, claim evidence, sources or launch experiments. Put source URLs and verification dates in the body of research notes. Record significant chronology and POV knowledge in separate notes when they differ.

An evidence entry has scene and digest. Run digests, reread the text, then attach the current SHA-256 to notes based on it. A draft evidence note requires at least one citation. An author intention can have an empty evidence list. Use a precise paragraph cue in the body if a scene is long. After a revision, render shows which citations need review. Verify the meaning before renewing the digest. The checker identifies stale evidence and registered ordering constraints. Detecting an unrecorded contradiction still requires reading the prose.

    {"id":"direction","section":"Author’s desk","state":"intention",
     "origin":"Author's last session","title":"Next decision",
     "body":"Copy or faithfully summarize the author's direction here.","evidence":[]}

Links have from, label and to. Endpoints can be any chapter, scene or note. Example labels include “changes”, “questions”, “appears in” and “pays off”. Use the specific label “must precede” between scenes only for an explicit requirement about disclosure in reading order. A flashback's calendar order alone does not impose this constraint.

## Revision and release

Before a substantial edit, retain an earlier version of the affected sources. Read current files immediately before changing them. Edit only the intended records and stop to reconcile simultaneous edits by another writer if present. Do not rebuild book.json from chat history. When updating several files, prepare new scene files first, update references, check, then regenerate HTML. A failed check preserves the sources. Recover unlisted scenes by linking them or moving retired material into an archive outside manuscript. Render writes its output atomically.

For a release, confirm current book title, byline, order, chapter titles and contents with the author. Set each scene's optional release_digest to its current digest only after author approval. Revisions invalidate that scene's approval. Resolve review items, run export to a new path and inspect the result. The exported HTML excludes research records, working titles, relationship labels and release notes. Use the publishing runbook to prepare and proof the intended retailer formats.
