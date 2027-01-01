import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import { type ChangeSpec, type EditorState, type Extension, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { linkLabel } from "../noteLinks";
import { isLiteral } from "./syntax";

// Ctrl/⌘+B and I, and pasting a web address onto selected words to make them a link.

const MARKS = { StrongEmphasis: "**", Emphasis: "*" };
type Style = keyof typeof MARKS;

interface Range {
  from: number;
  to: number;
}
/** Bold or italic text, with its symbols and (`inFrom`–`inTo`) without. */
interface Span extends Range {
  inFrom: number;
  inTo: number;
}

/** What opens a line before its words: indent, quote, heading, bullet or number, checkbox. */
const LINE_START = /^(?:\s|>|#{1,6}\s|(?:[-*+]|\d+[.)])\s(?:\[[ xX]\]\s)?)*/;

const treeOf = (state: EditorState, to: number) =>
  ensureSyntaxTree(state, to, 100) ?? syntaxTree(state);

function spansIn(state: EditorState, style: Style, { from, to }: Range): Span[] {
  const spans: Span[] = [];
  treeOf(state, to).iterate({
    from,
    to,
    enter({ name, node }) {
      if (name !== style) return;
      const { firstChild: open, lastChild: close } = node;
      if (open && close) {
        spans.push({ from: node.from, to: node.to, inFrom: open.to, inTo: close.from });
      }
    },
  });
  return spans;
}

/** The selection as one piece of words per line; symbols can't reach from one block to the next. */
function pieces(state: EditorState, selection: Range): Range[] {
  const found: Range[] = [];
  for (let pos = selection.from; pos <= selection.to; ) {
    const line = state.doc.lineAt(pos);
    pos = line.to + 1;
    let from = Math.max(selection.from, line.from + LINE_START.exec(line.text)![0].length);
    let to = Math.min(selection.to, line.to);
    // Links, code and maths are styled whole, or the symbols would break them.
    let literal = false;
    treeOf(state, line.to).iterate({
      from: line.from,
      to: line.to,
      enter({ name, node }) {
        if (!/^(Link|InlineCode|InlineMath|DisplayMath)$/.test(name)) return;
        if (node.from >= to || node.to <= from || (from <= node.from && to >= node.to)) return;
        const close = name === "Link" ? node.getChildren("LinkMark")[1] : null;
        if (close && from > node.from && to <= close.from) return; // some of its words
        if (!close && from >= node.from && to <= node.to) literal = true;
        from = Math.min(from, node.from);
        to = Math.max(to, node.to);
      },
    });
    const text = state.sliceDoc(from, Math.max(from, to));
    from += text.length - text.trimStart().length;
    to -= text.length - text.trimEnd().length;
    if (from < to && !literal) found.push({ from, to });
  }
  return found;
}

/** A piece without any symbols at its ends. */
function words(state: EditorState, { from, to }: Range): Range {
  const text = state.sliceDoc(from, to);
  const start = /^[*_~]*/.exec(text)![0].length;
  const end = start < text.length ? /[*_~]*$/.exec(text)![0].length : 0;
  return { from: from + start, to: to - end };
}

const around = (spans: Span[], { from, to }: Range) =>
  spans.find((s) => s.inFrom <= from && s.inTo >= to);

/** Take the style off a piece, leaving it on what's either side. */
function unstyle(state: EditorState, style: Style, piece: Range, span: Span): ChangeSpec[] {
  const before = state.sliceDoc(span.inFrom, piece.from).trimEnd();
  const after = state.sliceDoc(piece.to, span.inTo).trimStart();
  const onlySymbols = (text: string) => /^[*_~\s]*$/.test(text);
  return [
    onlySymbols(before)
      ? { from: span.from, to: span.inFrom }
      : { from: span.inFrom + before.length, insert: MARKS[style] },
    onlySymbols(after)
      ? { from: span.inTo, to: span.to }
      : { from: span.inTo - after.length, insert: MARKS[style] },
  ];
}

/** Put the style on a piece, as one run with any of it already styled. */
function restyle(state: EditorState, style: Style, piece: Range): ChangeSpec[] {
  const spans = spansIn(state, style, piece).filter((s) => s.to > piece.from && s.from < piece.to);
  const from = Math.min(piece.from, ...spans.map((s) => s.from));
  const to = Math.max(piece.to, ...spans.map((s) => s.to));
  return [
    { from, insert: MARKS[style] },
    ...spans.flatMap((s) => [
      { from: s.from, to: s.inFrom },
      { from: s.inTo, to: s.to },
    ]),
    { from: to, insert: MARKS[style] },
  ];
}

function toggleSelection(view: EditorView, style: Style) {
  const { state } = view;
  const { main } = state.selection;
  const found = pieces(state, main).map((piece) => {
    const inner = words(state, piece);
    return { piece, inner, span: around(spansIn(state, style, piece), inner) };
  });
  if (!found.length) return;
  const off = found.every((f) => f.span);
  const changes = state.changes(
    found.flatMap(({ piece, inner, span }) => {
      if (off) return unstyle(state, style, inner, span!);
      return span ? [] : restyle(state, style, piece);
    }),
  );
  view.dispatch({
    changes,
    selection: { anchor: changes.mapPos(main.from, 1), head: changes.mapPos(main.to, -1) },
    userEvent: "input",
    scrollIntoView: true,
  });
}

/** With nothing selected: start or stop styling what's typed next, or style the word it's in. */
function toggleAtCursor(view: EditorView, style: Style) {
  const { state } = view;
  const pos = state.selection.main.head;
  const symbol = MARKS[style];
  const line = state.doc.lineAt(pos);
  const go = (changes: ChangeSpec, cursor: number) =>
    view.dispatch({
      changes,
      selection: { anchor: cursor },
      userEvent: "input",
      scrollIntoView: true,
    });

  // Between symbols with nothing typed yet: 1 is italic, 2 bold, 3 both.
  const left = /\**$/.exec(line.text.slice(0, pos - line.from))![0].length;
  const right = /^\**/.exec(line.text.slice(pos - line.from))![0].length;
  if (left === right && left > 0 && left <= 3) {
    const on = style === "Emphasis" ? left !== 2 : left !== 1;
    const size = symbol.length;
    if (on) return go({ from: pos - size, to: pos + size }, pos - size);
    return go({ from: pos, insert: symbol + symbol }, pos + size);
  }

  const span = around(spansIn(state, style, { from: pos, to: pos }), { from: pos, to: pos });
  if (span) {
    if (/^[*_~]*$/.test(state.sliceDoc(pos, span.inTo))) return go([], span.to);
    const open = span.inFrom - span.from;
    return go(
      [
        { from: span.from, to: span.inFrom },
        { from: span.inTo, to: span.to },
      ],
      pos - open,
    );
  }

  const word = state.wordAt(pos);
  if (word && word.from < pos && pos < word.to) {
    return go(
      [
        { from: word.from, insert: symbol },
        { from: word.to, insert: symbol },
      ],
      pos + symbol.length,
    );
  }
  go({ from: pos, insert: symbol + symbol }, pos + symbol.length);
}

const toggle = (style: Style) => (view: EditorView) => {
  const { main } = view.state.selection;
  if (!main.empty) toggleSelection(view, style);
  else if (!isLiteral(view.state, main.head)) toggleAtCursor(view, style);
  return true;
};

const pasteLink = EditorView.domEventHandlers({
  paste(event, view) {
    const url = event.clipboardData?.getData("text/plain").trim() ?? "";
    const { state } = view;
    const { main } = state.selection;
    const text = state.sliceDoc(main.from, main.to);
    if (!/^https?:\/\/\S+$/i.test(url) || !text.trim() || /\n|^https?:\/\//i.test(text)) return false;
    if (isLiteral(state, main.from) || isLiteral(state, main.to)) return false;
    const address = url.replace(/\(/g, "%28").replace(/\)/g, "%29");
    const link = `[${linkLabel(text)}](${address})`;
    view.dispatch({
      changes: { from: main.from, to: main.to, insert: link },
      selection: { anchor: main.from + link.length },
      userEvent: "input.paste",
      scrollIntoView: true,
    });
    return true;
  },
});

export const formatting: Extension = [
  Prec.high(
    keymap.of([
      { key: "Mod-b", run: toggle("StrongEmphasis"), preventDefault: true },
      { key: "Mod-i", run: toggle("Emphasis"), preventDefault: true },
    ]),
  ),
  pasteLink,
];
