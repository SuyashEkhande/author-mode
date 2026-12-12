![Author Mode, a manuscript page folding into a bound book](media/author-mode-banner.jpg)

# Author Mode

**Write the book you have in mind. Get it ready to publish.**

Bring the part you already have. A paragraph in your notes app, a memory you keep returning to, or thirteen chapters you haven’t opened in months. Author Mode interviews you, keeps track of what you wrote, and helps you pick up the thread. You decide what happens and write the pages.

[Try the live book workspace](https://suyashekhande.github.io/author-mode/showcase/book.html#Overview) · [Download the skill](https://github.com/SuyashEkhande/author-mode/releases/latest/download/author-mode.zip) · [Use the chat edition](https://github.com/SuyashEkhande/author-mode/releases/latest/download/author-mode-chat.md)

## Install

From your writing project, run this command and choose your assistant.

```sh
npx skills add SuyashEkhande/author-mode --skill author-mode
```

The skills CLI requires Node.js 22.20+. To install across projects in one assistant, use the corresponding command. [Installer documentation](https://github.com/vercel-labs/skills)

| Assistant | Install or open | First use |
|---|---|---|
| Codex | `npx skills add SuyashEkhande/author-mode --skill author-mode -g -a codex` | Type `$author-mode` in a fresh chat. |
| Claude Code | `npx skills add SuyashEkhande/author-mode --skill author-mode -g -a claude-code` | Type `/author-mode` in a fresh session. |
| Other Agent Skills clients | Use the interactive installer above or place the complete `skills/author-mode` folder in your client's skills directory. | Ask the assistant to use Author Mode. Local rendering and export require filesystem access and Python 3.9+. |
| Chat assistants with file upload or pasted instructions | Download the chat edition above and attach it or paste it into a conversation. | Ask to start a book. Save the session handoff when you want to resume elsewhere. |

For a manual installation, extract the release ZIP and copy its `author-mode` directory into your client's skills folder. The local workspace tools use Python's standard library. Image generation uses the capabilities available in your assistant.

## Your first minute

> I have an idea for a book. Interview me. Start with what I already have.

The first question is small enough to answer: **“What do you already have for this book?”** If you bring a scene, the conversation begins there. When you return with a book folder, try **“Catch me up through the last scene and show me where I left a decision open.”**

## Write in the dashboard

Open **New chapter** to draft, or **Manuscript → Edit chapter** to revise existing scenes. Add a character or plot thread and choose what it connects to. The story map and charts reflect your saved edits immediately.

Use **Agent exchange** to connect the book folder or download a portable edits file. You can queue an editorial question against a particular scene. In Codex or Claude Code, ask Author Mode to sync this book. The agent merges your edits, checks continuity and renders the updated workspace. Linked browsers pick that snapshot up automatically. Other browsers can import it. Pending edits live on the device until exchanged. [Exchange and recovery guide](skills/author-mode/references/workspace.md)

## See it work

Open the dashboard and choose a chapter bar to read its passages. Select a numbered cell in **Editorial coverage** to find the notes behind it. The sample uses short public-domain passages from all twelve chapters of *Alice’s Adventures in Wonderland*. The review queue, citations, and chart values come from those files. [Explore the workspace](https://suyashekhande.github.io/author-mode/showcase/book.html#Overview)

![Author Mode workspace with manuscript analytics, a chapter-length chart, a review queue and an editorial coverage matrix](showcase/workspace.png)

| When you need help | What you get |
|---|---|
| Finding the shape of a book | An author-led interview and craft references spanning novels, reflective fables, memoir and practical nonfiction. [Craft library](skills/author-mode/references/craft.md) |
| Writing the next chapter | A scene-linked recap, open questions and ways to stage the next event you supply. [Workspace guide](skills/author-mode/references/workspace.md) |
| Finding an opening readers care about | A hook tied to a passage, a payoff and a reader test. [Reader hooks](skills/author-mode/references/hooks.md) |
| Revising in your own voice | Evidence from your own pages, a revision sequence and a local comparison against references you supply. [Editorial guide](skills/author-mode/references/editorial.md) |
| Preparing for publication | Manuscript-only HTML or text EPUB 3, cover direction, a Kindle and paperback checklist, pricing and excerpt campaigns. [Publishing guide](skills/author-mode/references/publishing.md) |

Your local book workspace includes private planning notes and spoilers. Share the clean export or an approved excerpt. The live sample contains only public-domain excerpts and example notes.

Run the project checks with `python3 -m unittest discover -s tests -v`. The [launch field notes](launch/plan.md) include the demo script and the assumptions being tested.
