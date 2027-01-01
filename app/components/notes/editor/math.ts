import type { BlockParser, InlineParser, MarkdownConfig } from "@lezer/markdown";

const DOLLAR = 36;
const BACKSLASH = 92;
const OPEN_PAREN = 40;
const OPEN_BRACKET = 91;

/** `$…$`, `\(…\)`, and `$$…$$` or `\[…\]` within a paragraph. */
const inline: InlineParser = {
  name: "Math",
  before: "Escape",
  parse(cx, next, pos) {
    let open: string, close: string;
    if (next === DOLLAR) {
      open = close = cx.char(pos + 1) === DOLLAR ? "$$" : "$";
    } else if (next === BACKSLASH && cx.char(pos + 1) === OPEN_PAREN) {
      [open, close] = ["\\(", "\\)"];
    } else if (next === BACKSLASH && cx.char(pos + 1) === OPEN_BRACKET) {
      [open, close] = ["\\[", "\\]"];
    } else {
      return -1;
    }
    const from = pos + open.length;
    const length = cx.slice(from, cx.end).indexOf(close);
    if (length < 1) return -1;
    const display = open === "$$" || open === "\\[";
    return cx.addElement(
      cx.elt(display ? "DisplayMath" : "InlineMath", pos, from + length + close.length),
    );
  },
};

/** `$$` on a line of its own, down to the next line that ends with `$$`. */
const block: BlockParser = {
  name: "MathBlock",
  before: "FencedCode",
  parse(cx, line) {
    const text = line.text.slice(line.pos).trimEnd();
    if (!text.startsWith("$$")) return false;
    const from = cx.lineStart + line.pos;
    let to = from + text.length;
    const closed = text.length > 4 && text.endsWith("$$");
    // "$$x$$ and more" is a paragraph with maths in it.
    if (!closed && text.indexOf("$$", 2) > 0) return false;
    if (!closed) {
      while (cx.nextLine()) {
        const end = line.text.trimEnd();
        to = cx.lineStart + end.length;
        if (end.endsWith("$$")) break;
      }
    }
    cx.nextLine();
    cx.addElement(cx.elt("MathBlock", from, to));
    return true;
  },
  endLeaf: (_cx, line) => line.text.slice(line.pos).startsWith("$$"),
};

/** LaTeX for the Markdown parser, in the forms `components/reader/Markdown.tsx` renders. */
export const mathSyntax: MarkdownConfig = {
  defineNodes: ["InlineMath", "DisplayMath", { name: "MathBlock", block: true }],
  parseInline: [inline],
  parseBlock: [block],
};

/** The LaTeX inside its delimiters, or "" if it isn't closed (or is empty). */
export function latexOf(source: string): string {
  const m = /^(\$\$|\$|\\\(|\\\[)([\s\S]*?)(\$\$|\$|\\\)|\\\])$/.exec(source);
  return m ? m[2].trim() : "";
}
