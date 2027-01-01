import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import {
  type EditorSelection,
  type EditorState,
  type Extension,
  type Range,
  RangeSet,
  StateEffect,
  StateField,
} from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";
import type { SyntaxNodeRef } from "@lezer/common";
import { linkedNote } from "../noteLinks";
import { latexOf } from "./math";
import { BulletWidget, CheckboxWidget, MarkdownWidget, MathWidget } from "./widgets";
import styles from "./Editor.module.css";

// Markdown that looks finished while you write it: the symbols are hidden and their effect shown,
// except on the piece the cursor is in, which shows its source. The text itself is never changed.

/** Where the source shows: the selection while the editor is being used, else nowhere. */
type Reveal = EditorSelection | null;

interface Preview {
  reveal: Reveal;
  focused: boolean;
  /** Nothing typed or moved since it opened: the cursor is only waiting, so no source shows yet. */
  untouched: boolean;
  /** The mouse is down: hold still, so text doesn't shift under it mid-click. */
  pressed: boolean;
  decorations: DecorationSet;
  /** Hidden list indentation and link addresses, which the cursor steps over. */
  atomic: DecorationSet;
}

const setFocus = StateEffect.define<boolean>();
const setPressed = StateEffect.define<{ pressed: boolean; focused: boolean }>();

const hide = Decoration.replace({});
const mark = (name: string) => Decoration.mark({ class: name });
const SYMBOL = mark(styles.symbol);
const MARKER = mark(styles.marker);
const SOURCE = mark(styles.source);
const SPANS: Record<string, Decoration> = {
  StrongEmphasis: mark(styles.strong),
  Emphasis: mark(styles.emphasis),
  Strikethrough: mark(styles.strike),
  InlineCode: mark(styles.code),
};
/** Only these open from a note. */
const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

function build(state: EditorState, reveal: Reveal): Pick<Preview, "decorations" | "atomic"> {
  const { doc } = state;
  const ranges: Range<Decoration>[] = [];
  const atomic: Range<Decoration>[] = [];
  const lines = new Map<number, { classes: Set<string>; depth: number }>();

  const touched = (from: number, to: number) =>
    reveal !== null && reveal.ranges.some((r) => r.from <= to && r.to >= from);
  const lineTouched = (pos: number) => {
    const line = doc.lineAt(pos);
    return touched(line.from, line.to);
  };
  const add = (from: number, to: number, deco: Decoration) => {
    if (from < to) ranges.push(deco.range(from, to));
  };
  /** Hide a symbol, or grey it while its piece is being edited. */
  const symbol = (from: number, to: number, shown: boolean) => add(from, to, shown ? SYMBOL : hide);
  const styleLines = (from: number, to: number, name: string, depth = 0) => {
    for (let pos = from; pos <= to; ) {
      const line = doc.lineAt(pos);
      const entry = lines.get(line.from) ?? { classes: new Set<string>(), depth: 0 };
      entry.classes.add(name);
      entry.depth = Math.max(entry.depth, depth);
      lines.set(line.from, entry);
      pos = line.to + 1;
    }
  };
  /** The position after a symbol and the one space that follows it. */
  const pastSpace = (pos: number) => (doc.sliceString(pos, pos + 1) === " " ? pos + 1 : pos);
  /** Show `widget` in place of the source, unless the cursor is in it. */
  const replace = (node: SyntaxNodeRef, widget: MathWidget | MarkdownWidget) => {
    if (touched(node.from, node.to)) add(node.from, node.to, SOURCE);
    else add(node.from, node.to, Decoration.replace({ widget }));
    return false;
  };

  const tree = ensureSyntaxTree(state, doc.length, 50) ?? syntaxTree(state);
  tree.iterate({
    enter(node) {
      const { name, from, to } = node;

      const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(name);
      if (heading) {
        // "text", then "-" below: a list being started, not a heading yet.
        const underline = name.startsWith("Setext") ? node.node.lastChild : null;
        if (underline && underline.to - underline.from < 2) return;
        styleLines(from, to, styles[`h${heading[1]}`]);
        return;
      }
      if (name in SPANS) {
        add(from, to, SPANS[name]);
        const shown = touched(from, to);
        for (let c = node.node.firstChild; c; c = c.nextSibling) {
          if (/^(Emphasis|Strikethrough|Code)Mark$/.test(c.name)) symbol(c.from, c.to, shown);
        }
        return;
      }

      switch (name) {
        case "HeaderMark":
          // After "## ", or an underline.
          symbol(from, Math.min(pastSpace(to), doc.lineAt(from).to), lineTouched(from));
          return;
        case "QuoteMark":
          symbol(from, pastSpace(to), lineTouched(from));
          return;
        case "Blockquote":
          styleLines(from, to, styles.quote);
          return;
        case "FencedCode":
        case "CodeBlock":
          styleLines(from, to, styles.codeBlock);
          for (let c = node.node.firstChild; c; c = c.nextSibling) {
            if (c.name === "CodeMark" || c.name === "CodeInfo") add(c.from, c.to, SYMBOL);
          }
          return false;
        case "HorizontalRule":
          if (!lineTouched(from)) {
            styleLines(from, to, styles.rule);
            add(from, to, hide);
          }
          return;
        case "Escape":
          symbol(from, from + 1, touched(from, to));
          return;

        case "ListItem": {
          let depth = 0;
          for (let p = node.node.parent; p; p = p.parent) if (p.name === "ListItem") depth++;
          const bullet = node.node.firstChild;
          if (bullet?.name !== "ListMark") return;
          const line = doc.lineAt(bullet.from);
          styleLines(bullet.from, bullet.from, styles.item, depth + 1);
          // The line's indent shows the depth, so its leading spaces don't have to.
          if (/^\s+$/.test(doc.sliceString(line.from, bullet.from))) {
            add(line.from, bullet.from, hide);
            atomic.push(hide.range(line.from, bullet.from));
          }
          const after = pastSpace(bullet.to);
          const isBullet = node.node.parent?.name === "BulletList";
          const task = bullet.nextSibling?.name === "Task";
          if (isBullet && !touched(bullet.from, bullet.to)) {
            add(
              bullet.from,
              after,
              task ? hide : Decoration.replace({ widget: new BulletWidget() }),
            );
          } else {
            add(bullet.from, after, MARKER);
          }
          return;
        }
        case "TaskMarker":
          if (!touched(from, to)) {
            const done = /x/i.test(doc.sliceString(from, to));
            add(from, pastSpace(to), Decoration.replace({ widget: new CheckboxWidget(done) }));
          }
          return;

        case "Link": {
          const url = node.node.getChild("URL");
          // "[1]" is only a link once it has somewhere to go.
          if (!url) return;
          const shown = touched(from, to);
          const text = node.node.getChildren("LinkMark");
          const href = doc.sliceString(url.from, url.to);
          const noteId = linkedNote(href);
          if (noteId) {
            const [open, close] = text;
            if (open.to === close.from) return; // no words left to show, so show the source
            add(
              from,
              to,
              Decoration.mark({
                class: styles.noteLink,
                attributes: { "data-note-link": noteId },
              }),
            );
            symbol(open.from, open.to, shown);
            symbol(close.from, close.to, shown);
            // The address is only an id, so it never shows.
            add(close.to, to, hide);
            atomic.push(hide.range(close.to, to));
            return;
          }
          link(from, to, href);
          symbol(text[0].from, text[0].to, shown);
          if (text[1]) symbol(text[1].from, to, shown);
          return;
        }
        case "URL":
          if (node.node.parent?.name !== "Link") {
            const url = doc.sliceString(from, to);
            link(from, to, /^www\./i.test(url) ? `https://${url}` : url);
          }
          return;

        case "InlineMath":
        case "DisplayMath":
        case "MathBlock": {
          const latex = latexOf(doc.sliceString(from, to));
          if (!latex) return false;
          return replace(node, new MathWidget(latex, name !== "InlineMath"));
        }
        case "Table":
        case "Image":
          // Within a quote, every line after the first starts with the quote's own "> ".
          return replace(
            node,
            new MarkdownWidget(doc.sliceString(from, to).replace(/^[ \t]*(>[ \t]?)+/gm, "")),
          );
      }
    },
  });

  function link(from: number, to: number, href: string) {
    if (!SAFE_LINK.test(href)) return;
    add(
      from,
      to,
      Decoration.mark({
        class: styles.link,
        attributes: { "data-href": href, title: `${href}\nCtrl/⌘ + click to open` },
      }),
    );
  }

  for (const [from, { classes, depth }] of lines) {
    ranges.push(
      Decoration.line({
        attributes: {
          class: [...classes].join(" "),
          ...(depth > 0 && { style: `--depth: ${depth}` }),
        },
      }).range(from),
    );
  }
  return { decorations: Decoration.set(ranges, true), atomic: RangeSet.of(atomic, true) };
}

const preview = StateField.define<Preview>({
  create: (state) => ({
    reveal: null,
    focused: false,
    untouched: true,
    pressed: false,
    ...build(state, null),
  }),
  update(value, tr) {
    let { focused, pressed } = value;
    let untouched = value.untouched && !tr.docChanged && !tr.selection;
    for (const e of tr.effects) {
      if (e.is(setFocus)) focused = e.value;
      if (e.is(setPressed)) {
        pressed = e.value.pressed;
        untouched = false;
        if (!pressed) focused = e.value.focused;
      }
    }
    if (pressed && !tr.docChanged) return { ...value, focused, untouched, pressed };
    const reveal = focused && !untouched ? tr.state.selection : null;
    if (
      tr.docChanged ||
      syntaxTree(tr.startState) !== syntaxTree(tr.state) ||
      (reveal === null ? value.reveal !== null : !value.reveal?.eq(reveal))
    ) {
      return { reveal, focused, untouched, pressed, ...build(tr.state, reveal) };
    }
    return { ...value, reveal, focused, untouched, pressed };
  },
  provide: (field) => [
    EditorView.decorations.from(field, (v) => v.decorations),
    EditorView.atomicRanges.of((view) => view.state.field(field).atomic),
  ],
});

const pointer = EditorView.domEventHandlers({
  mousedown(event, view) {
    const href = (event.target as HTMLElement).closest<HTMLElement>("[data-href]")?.dataset.href;
    if (href && event.button === 0 && (event.ctrlKey || event.metaKey)) {
      window.open(href, "_blank", "noopener,noreferrer");
      return true;
    }
    if (event.button !== 0) return false;
    view.dispatch({ effects: setPressed.of({ pressed: true, focused: true }) });
    window.addEventListener(
      "mouseup",
      () => {
        // After CodeMirror's own mouseup; the editor may be gone by then.
        setTimeout(() => {
          if (!view.dom.isConnected) return;
          view.dispatch({ effects: setPressed.of({ pressed: false, focused: view.hasFocus }) });
        });
      },
      { once: true },
    );
    return false;
  },
});

export const livePreview: Extension = [
  preview,
  pointer,
  EditorView.focusChangeEffect.of((_state, focusing) => setFocus.of(focusing)),
];
