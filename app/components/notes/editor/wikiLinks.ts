import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  acceptCompletion,
  autocompletion,
  completionStatus,
  pickedCompletion,
  startCompletion,
} from "@codemirror/autocomplete";
import { type EditorState, type Extension, Prec } from "@codemirror/state";
import { EditorView, keymap, tooltips } from "@codemirror/view";
import katex from "katex";
import { getJson, sendJson } from "@/components/api";
import { matchesFilter } from "@/components/search/filter";
import type { Note, NoteSummary } from "@/types";
import { linkLabel, linkedNote, noteLink } from "../noteLinks";
import { isLiteral, nodeAt } from "./syntax";
import styles from "./Editor.module.css";

// Typing `[[` offers notes to link, or to make a new one. What's put in the text is a Markdown
// link (see noteLinks.ts); livePreview.ts shows it as just its words.

export interface NoteLinking {
  /** The note being written, which can't link to itself. */
  noteId?: string;
  /** The subject for notes made from a link. */
  subjectId: string | null;
  /** Follow a link; left out where that would lose what's being written. */
  onOpen?: (id: string) => void;
  /** A note was made from a link. */
  onCreated?: () => void;
}

const MAX_SHOWN = 8;
const MAX_TITLE = 300;
/** `[[` and what's typed after it, up to the cursor. */
const TYPED = /\[\[([^[\]\n]*)$/;

const sameTitle = (a: string, b: string) =>
  a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

/** The link to a note around a position, if it's in one (its edges included). */
function linkAt(state: EditorState, pos: number) {
  for (const side of [-1, 1] as const) {
    for (
      let node: ReturnType<typeof nodeAt> | null = nodeAt(state, pos, side);
      node;
      node = node.parent
    ) {
      const url = node.name === "Link" ? node.getChild("URL") : null;
      if (!url || !linkedNote(state.sliceDoc(url.from, url.to))) continue;
      const [open, close] = node.getChildren("LinkMark");
      return { from: node.from, to: node.to, labelFrom: open.to, labelTo: close.from };
    }
  }
  return null;
}

/** The end of a link being typed: a "]]" that's already there is part of it. */
const pastBrackets = (state: EditorState, pos: number) =>
  state.sliceDoc(pos, pos + 2) === "]]" ? pos + 2 : pos;

/** Delete a link whole from its outer edge; from just inside it, keep its words. */
function deleteLink(forward: boolean) {
  return (view: EditorView) => {
    const { main } = view.state.selection;
    const link = main.empty && linkAt(view.state, main.head);
    if (!link) return false;
    if (main.head === (forward ? link.from : link.to)) {
      view.dispatch({
        changes: { from: link.from, to: link.to },
        userEvent: "delete",
        scrollIntoView: true,
      });
      return true;
    }
    if (main.head === (forward ? link.labelTo : link.labelFrom)) {
      view.dispatch({
        changes: [
          { from: link.from, to: link.labelFrom },
          { from: link.labelTo, to: link.to },
        ],
        userEvent: "delete",
      });
      return true;
    }
    return false;
  };
}

/** A title for the list, with its maths typeset. */
function titleElement(completion: Completion): HTMLElement {
  const el = document.createElement("span");
  el.className = styles.suggestion;
  completion.label.split(/\$([^$]+)\$/).forEach((part, i) => {
    const piece = document.createElement("span");
    if (i % 2) piece.innerHTML = katex.renderToString(part, { throwOnError: false });
    else piece.textContent = part;
    el.append(piece);
  });
  return el;
}

/** `parent` holds the list of suggestions: the window the editor is in, or the page. */
export function wikiLinks(linking: () => NoteLinking | undefined, parent: HTMLElement): Extension {
  // Fetched as each `[[` is opened, so a note made a moment ago is there.
  let notes: NoteSummary[] = [];
  let fetched = { from: -1, at: 0 };

  function insert(view: EditorView, from: number, to: number, link: string, picked?: Completion) {
    view.dispatch({
      changes: { from, to: pastBrackets(view.state, to), insert: link },
      selection: { anchor: from + link.length },
      userEvent: "input.complete",
      annotations: picked && pickedCompletion.of(picked),
      scrollIntoView: true,
    });
  }

  /** Link what was typed at `from`, after a wait in which typing may have carried on. */
  function swap(view: EditorView, from: number, typed: string, note: Pick<Note, "id" | "title">) {
    if (!view.dom.isConnected) return;
    const { doc, selection } = view.state;
    const at =
      doc.sliceString(from, from + typed.length) === typed ? from : doc.toString().indexOf(typed);
    if (at < 0) return;
    const changes = view.state.changes({
      from: at,
      to: pastBrackets(view.state, at + typed.length),
      insert: noteLink(note.id, note.title),
    });
    view.dispatch({
      changes,
      selection: { anchor: changes.mapPos(selection.main.head, 1) },
      userEvent: "input.complete",
    });
  }

  async function create(view: EditorView, completion: Completion, from: number, to: number) {
    const typed = view.state.sliceDoc(from, to);
    // Closes the list; the text stays as typed until there's a note to link to.
    view.dispatch({ annotations: pickedCompletion.of(completion) });
    const { subjectId, onCreated } = linking() ?? {};
    const res = await sendJson("/api/notes", "POST", {
      title: typed.slice(2).trim(),
      subjectId,
    }).catch(() => null);
    if (!res?.ok) return;
    const note = (await res.json()) as Note;
    onCreated?.();
    swap(view, from, typed, note);
  }

  async function suggest(context: CompletionContext): Promise<CompletionResult | null> {
    const typed = context.matchBefore(TYPED);
    if (!typed || !linking() || isLiteral(context.state, context.pos)) return null;
    if (fetched.from !== typed.from || Date.now() - fetched.at > 10_000) {
      notes = await getJson<NoteSummary[]>("/api/notes").catch(() => notes);
      notes.sort((a, b) => b.updated_at - a.updated_at);
      fetched = { from: typed.from, at: Date.now() };
      if (context.aborted) return null;
    }
    const query = typed.text.slice(2).trim();
    const self = linking()?.noteId;
    const options: Completion[] = notes
      .filter((n) => n.id !== self && matchesFilter(n.title, query))
      // The one typed in full comes first.
      .sort((a, b) => Number(sameTitle(b.title, query)) - Number(sameTitle(a.title, query)))
      .slice(0, MAX_SHOWN)
      .map((n) => ({
        label: n.title,
        apply: (view, completion, from, to) =>
          insert(view, from, to, noteLink(n.id, n.title), completion),
      }));
    if (query && query.length <= MAX_TITLE && !notes.some((n) => sameTitle(n.title, query))) {
      options.push({
        label: `Create “${query}”`,
        type: "create",
        apply: (view, completion, from, to) => void create(view, completion, from, to),
      });
    }
    return options.length ? { from: typed.from, options, filter: false } : null;
  }

  /** The shortcut for `[[`; with words selected, it looks for those. */
  function start(view: EditorView) {
    const { state } = view;
    const { main } = state.selection;
    const words = state.sliceDoc(main.from, main.to);
    const skip = words.includes("\n") || isLiteral(state, main.head) || linkAt(state, main.head);
    if (!linking() || skip) return true;
    const insert = `[[${linkLabel(words)}`;
    view.dispatch({
      changes: { from: main.from, to: main.to, insert },
      selection: { anchor: main.from + insert.length },
      userEvent: "input",
      scrollIntoView: true,
    });
    return startCompletion(view);
  }

  /** Typing the closing `]]` links the note with exactly that title. */
  const closing = EditorView.updateListener.of((update) => {
    if (!linking() || !update.transactions.some((tr) => tr.isUserEvent("input.type"))) return;
    const { head } = update.state.selection.main;
    const line = update.state.doc.lineAt(head);
    const typed = /\[\[([^[\]]+)\]\]$/.exec(line.text.slice(0, head - line.from));
    if (!typed || isLiteral(update.state, head)) return;
    void getJson<NoteSummary[]>("/api/notes")
      .catch(() => [])
      .then((all: NoteSummary[]) => {
        const self = linking()?.noteId;
        const note = all.find((n) => n.id !== self && sameTitle(n.title, typed[1]));
        if (note) swap(update.view, head - typed[0].length, typed[0], note);
      });
  });

  // A click follows a link, unless the cursor was already in it to change its words.
  let pressed: string | null = null;
  const target = (event: Event) =>
    (event.target as HTMLElement).closest<HTMLElement>("[data-note-link]");
  const pointer = EditorView.domEventHandlers({
    mousedown(event, view) {
      const el = target(event);
      const link = el && linkAt(view.state, view.posAtDOM(el));
      const { head } = view.state.selection.main;
      const editing = view.hasFocus && !!link && head >= link.from && head <= link.to;
      pressed = el && event.button === 0 && !editing ? el.dataset.noteLink! : null;
      return false;
    },
    click(event, view) {
      const el = target(event);
      if (!el) return false;
      event.preventDefault(); // a link inside a drawn table
      const id = el.dataset.noteLink!;
      if (pressed === id && view.state.selection.main.empty) linking()?.onOpen?.(id);
      return true;
    },
    keydown(event, view) {
      // Escape closes the list, not the window around the editor as well.
      if (event.key === "Escape" && completionStatus(view.state)) event.stopPropagation();
      return false;
    },
  });

  return [
    Prec.high(pointer),
    Prec.high(
      keymap.of([
        ...["Backspace", "Mod-Backspace", "Alt-Backspace"].map((key) => ({
          key,
          run: deleteLink(false),
        })),
        ...["Delete", "Mod-Delete", "Alt-Delete"].map((key) => ({ key, run: deleteLink(true) })),
        { key: "Tab", run: acceptCompletion },
        { key: "Mod-Shift-k", run: start, preventDefault: true },
      ]),
    ),
    closing,
    tooltips({ parent }),
    autocompletion({
      override: [suggest],
      icons: false,
      tooltipClass: () => styles.suggestions,
      optionClass: (c) => (c.type === "create" ? styles.create : ""),
      addToOptions: [{ render: titleElement, position: 50 }],
    }),
  ];
}
