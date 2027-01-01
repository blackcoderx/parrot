# Parrot

![Parrot's Today page: a drawer of subject cards beside the sidebar](app/public/parrot.png)

A local-first study reader for PDFs: textbooks, lecture notes and research papers. Sort your files
into subjects, read and highlight them, take notes and link the ideas in them, ask an AI about any
passage or figure, and turn what you read into spaced-repetition flashcards. Everything runs on
your own machine; fork it and go.

## Features

### Today and the sidebar

- **Today**: a drawer of index cards, one for each school subject. The subject that needs you most
  is at the front, with its trails of notes (or its files, until it has notes) and one button to
  review what's due or keep reading. Click another tab to pull that card forward.
- **Sidebar**: search, inbox, notes, flashcards, files, web clips and your subjects. Collapse it to
  an icon; hover the icon to peek at it, click to keep it open.
- **Subjects**: each has its own page with tabs for its flashcards, its linked notes, its notes &
  highlights across every file, its web clips and its files.
- **Files**: every PDF, with search. Rename a file, move it to another subject, or remove it.
- **Add PDF**: pick a PDF and choose the subject it belongs to.
- **Deadlines**: the nearest one sits at the bottom of the sidebar. Click it for the **Deadlines**
  window (a tear-off countdown, the month, and your list), the **Focus timer**, the light / dark
  **Theme**, and **Settings**.

### Reader

![The PDF reader with Ask Parrot and the focus timer open](app/public/reader.png)

- Continuous-scroll PDF reader with zoom, a page box, and reopening at the last page you read.
- **Contents** sidebar to jump to any section, and a **Notes** tab listing every note and
  highlight by page.
- **Find** (Ctrl/⌘+F) searches the whole document, not just the pages on screen.
- **Reading modes**: Light, Sepia and Dark.

### Highlights and notes

- Select text for a menu of **Copy**, **Highlight**, **Ask Parrot**, **Note** and **Flashcard**.
- Highlights come in several colours, are saved, and stay aligned at any zoom.
- **Notes** support Markdown and LaTeX (`$x^2$`, `$$…$$`) with Write / Preview. Attach a note to
  selected text, to a region with the **note pen**, or to the page itself with **New note**.
- The note window opens large and centred; drag it by its header and resize it from the corner.

### Linked notes (Zettelkasten)

![Three linked notes open side by side, each following on from the one before](app/public/notes.png)

A **linked note** is one idea in your own words, with a title that states it. Start one with
**New note** on Today, Notes or a subject's page.

**Writing**

- **It formats as you type**: `**bold**`, headings, lists, checkboxes, tables and `$x^2$` turn into
  the real thing as you write, and show their symbols only where your cursor is. Your text stays
  plain Markdown + LaTeX.
- Click a card to open the note as a **full page**, ready to type in, with the passage it came from,
  its trail and its linked notes beside it. It saves by itself.
- **Ctrl/⌘+B** and **Ctrl/⌘+I** make text bold or italic. Paste a web address onto selected words to
  make them a link.

**Trails**

- Notes that follow on from each other make a **trail**. Opening any note shows its whole trail side
  by side, in order, as cards of the same size.
- **Add the next note** at the end carries a trail on. To branch off from an earlier note, use its
  **…** menu; the card where a trail splits lets you switch between the ways on.
- On the **Notes** page, fold a trail with the arrow next to it, or all of them with **Fold all**.

**Links**

- **Link as you write**: type `[[` (or press **Ctrl/⌘+Shift+K**) and pick a note, or create a new one
  with what you typed. Renaming a note updates the links to it, except ones you've reworded.
- **Peek**: point at a link to see the note without leaving the page. Click it to open the note.
- **Link a note** connects two notes without mentioning one in the other's text, even across
  subjects. Say why they belong together (optional, but it's what you'll want to know weeks later).
  For example, "Gradient descent walks downhill on the loss" links to "A model that fits noise will
  not generalise" because "this says when to stop trusting the fit".
- Every link shows on both notes. Point at it under **Linked notes** and click the pencil to change
  the reason or remove it; a link you typed goes when you delete it from the text.

**Inbox, sources and export**

- The **Inbox** collects quick thoughts (notes saved without a title), the notes you write in PDFs,
  and your web clips. Turn each into a linked note, or dismiss it; dismissing never deletes the
  original.
- A note made from a PDF or web clip links back to the exact spot, and one from a PDF can be made
  into a flashcard.
- **Export as Markdown** (the **…** menu on the Notes page) downloads every linked note and quick
  thought in a zip: one plain file per note, in a folder per subject, with links written the way
  Obsidian reads them. Notes written in PDFs and web clips aren't included.

### Search

- **Ctrl/⌘+K** anywhere (or **Search** in the sidebar) searches every note, linked note,
  highlight and web clip as you type. Partial words match ("vect" finds "vector"), and
  accents don't matter.
- Narrow to notes, highlights or web clips, or to one subject. Each result shows the matching
  passage and where it's from.
- Opening a result takes you to the exact spot: the PDF scrolls to the highlight and a note
  opens; a web clip is found and highlighted on the Web clips page.
- The reader's Notes tab and each subject's Notes & highlights tab also have a filter box.

### Ask Parrot (AI)

- Chat about selected text, or use the **AI pen** to capture a figure, table or equation and ask
  about it.
- Replies render Markdown and LaTeX.
- **Save** a thread and it's pinned to a highlight; click the highlight to reopen it.
- Works with 9 providers, including local models (see below), and can optionally search the web.

### Flashcards (spaced repetition)

- Make cards by hand, or let the AI draft one from selected text for you to review and save.
- Each card remembers where it came from (page and section) and jumps back there. Add your own
  tags, and review by section or tag.
- **Study sessions** schedule cards with FSRS: grade each one Again / Hard / Good / Easy, and the
  buttons show when you'll see it next. Due cards plus up to 20 new ones a day.
- Cards move from *new* through *learning*, *familiar* and *confident* to *mastered* as you
  learn them.
- Study one document's deck in the reader, one subject from its page, or everything from
  **Flashcards** in the sidebar.

### Web clips (browser extension)

- Select text on any website, right-click **Save to Parrot**, add a note, and file it under a
  subject or leave it Unsorted.
- Right-click **Ask Parrot** to chat about the passage in a side panel, and save the thread with
  the clip.
- Clips show under **Web clips** in the sidebar (filter by subject or Unsorted) and in each
  subject's **Web clips** tab. Edit the note, move the clip, or continue its thread there, and
  click its title to jump back to the exact passage on the page.

### Focus timer

- A Pomodoro timer in a floating window that keeps running while you move between files and
  survives a reload.
- Adjustable focus and break lengths, and a day streak.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| Ctrl/⌘+K | Search notes, highlights and web clips (anywhere) |
| Ctrl/⌘+Enter | Save the note in the New note window |
| Ctrl/⌘+B, Ctrl/⌘+I | Bold, italic (writing a linked note) |
| Ctrl/⌘+Shift+K | Link to another note, like typing `[[` (writing a linked note) |
| Ctrl/⌘+F | Find in the document (reader) |
| Ctrl/⌘+B | Contents sidebar (reader) |
| N | New note on this page (reader) |
| F | This document's flashcards (reader) |
| Shift+F | New flashcard (reader) |
| Esc | Close the open window |

## Stack

- **Next.js** (App Router) + **React**, run with **Bun**
- **Base UI** headless components, styled with plain CSS Modules (no Tailwind)
- **better-sqlite3** for everything stored locally
- **react-pdf** (pdf.js) for rendering; **react-markdown** + **KaTeX** for notes and replies
- **CodeMirror 6** for the linked-note editor
- **ts-fsrs** for flashcard scheduling
- **Vercel AI SDK** harness — multi-provider (Claude, GPT, Google Gemini, xAI, Groq, OpenRouter,
  Ollama, LM Studio, and any OpenAI-compatible endpoint), with an optional web-search tool

## Getting started

The app lives in `app/`; run everything from there.

```bash
cd app
bun install
bun run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Where your data lives

Parrot keeps everything in an app-data folder in your home directory, never in the repo:

```
~/.parrot/
  parrot.db      SQLite: documents, subjects, highlights & notes, chats, flashcards and
                 reviews, focus sessions, deadlines, web clips, linked notes, settings
  pdfs/          your uploaded PDFs, one file per document
  backups/       a copy of parrot.db from before linked notes were added to it, if yours is
                 from an older version
  config.json    optional API keys (see below)
```

To reset Parrot, delete `~/.parrot`.

## Configure an AI provider

API keys are never written to `parrot.db`. Put them in `app/.env.local`, starting from the
example file:

```bash
cd app
cp .env.example .env.local
```

…or in `~/.parrot/config.json`, keyed by provider id (environment variables win if both are set):

```json
{
  "anthropic": { "apiKey": "sk-ant-…" },
  "tavily": { "apiKey": "tvly-…" }
}
```

Then open **Settings** (in the menu at the bottom of the sidebar) to pick the active provider and
model. Local runtimes (Ollama, LM Studio) need no key — just their base URL. Supported keys:

| Provider | Env var | `config.json` id | Notes |
| --- | --- | --- | --- |
| Claude | `ANTHROPIC_API_KEY` | `anthropic` | |
| OpenAI | `OPENAI_API_KEY` | `openai` | |
| Google (Gemini) | `GOOGLE_GENERATIVE_AI_API_KEY` | `google` | |
| xAI (Grok) | `XAI_API_KEY` | `xai` | |
| Groq | `GROQ_API_KEY` | `groq` | |
| OpenRouter | `OPENROUTER_API_KEY` | `openrouter` | |
| Ollama | — | `ollama` | `OLLAMA_BASE_URL` (default `http://localhost:11434/v1`) |
| LM Studio | — | `lmstudio` | `LMSTUDIO_BASE_URL` (default `http://localhost:1234/v1`) |
| OpenAI-compatible | `OPENAI_COMPATIBLE_API_KEY` | `openai-compatible` | set the base URL in Settings |

Ask Parrot and AI-drafted flashcards send the selected text (or the cropped region image) to your
configured provider; with web search on, the model's search queries go to your search backend.
Your files, notes and cards stay on your machine.

## Web search (optional)

Give the AI a `web_search` tool it can call for current information — recent papers, latest
results, an author's other work, anything past the model's knowledge cutoff. It's **off by
default**; enable it and pick a backend in **Settings → Web search**. Bring your own key:

| Backend | Env var | `config.json` id |
| --- | --- | --- |
| Tavily | `TAVILY_API_KEY` | `tavily` |
| Exa | `EXA_API_KEY` | `exa` |

The tool is only offered to the model when web search is enabled **and** a key is present, so it
works with any provider that supports tool calls — including local runtimes.

## Browser extension

The `extension/` folder is a Chrome / Edge extension for saving web clips. With Parrot running,
open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load
unpacked**, and pick the `extension` folder. If Parrot isn't on `http://localhost:3000` (the
Windows package uses `3737`), set the address in the extension's options. See
[extension/README.md](extension/README.md).

## Share it as a Windows app

```bash
cd app
bun run package:win
```

This builds `app/dist/parrot-windows.zip`: a standalone server with a portable `node.exe` and a
**Start Parrot** launcher (it serves on `http://127.0.0.1:3737`, this machine only). The recipient
needs nothing installed. Their data goes to their own `%USERPROFILE%\.parrot`, and AI features use
the keys in their `config.json`. Your `.env` files are left out of the package.
