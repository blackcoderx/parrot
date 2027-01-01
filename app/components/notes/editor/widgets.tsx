import { type EditorView, WidgetType } from "@codemirror/view";
import katex from "katex";
import { useEffect } from "react";
import { type Root, createRoot } from "react-dom/client";
import Markdown from "@/components/reader/Markdown";
import styles from "./Editor.module.css";

/** LaTeX, typeset. */
export class MathWidget extends WidgetType {
  constructor(
    readonly latex: string,
    readonly display: boolean,
  ) {
    super();
  }
  eq(other: MathWidget) {
    return other.latex === this.latex && other.display === this.display;
  }
  toDOM() {
    const el = document.createElement("span");
    el.className = this.display ? styles.displayMath : styles.inlineMath;
    // KaTeX escapes what it's given, and shows a mistake in red rather than throwing.
    el.innerHTML = katex.renderToString(this.latex, {
      displayMode: this.display,
      throwOnError: false,
    });
    return el;
  }
  ignoreEvent() {
    return false; // a click puts the cursor there, which shows the source
  }
}

const roots = new WeakMap<HTMLElement, Root>();

/** A table or picture, shown the way the rest of Parrot shows it. */
export class MarkdownWidget extends WidgetType {
  constructor(readonly source: string) {
    super();
  }
  eq(other: MarkdownWidget) {
    return other.source === this.source;
  }
  toDOM(view: EditorView) {
    const el = document.createElement("span");
    el.className = styles.block;
    const root = createRoot(el);
    roots.set(el, root);
    root.render(<Rendered source={this.source} view={view} />);
    return el;
  }
  destroy(el: HTMLElement) {
    // Not while React may be rendering the page around the editor.
    setTimeout(() => roots.get(el)?.unmount());
  }
  ignoreEvent() {
    return false;
  }
}

function Rendered({ source, view }: { source: string; view: EditorView }) {
  // React fills it in after the editor has measured the line.
  useEffect(() => view.requestMeasure(), [view]);
  return <Markdown>{source}</Markdown>;
}

export class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const el = document.createElement("span");
    el.className = styles.marker;
    el.textContent = "•";
    return el;
  }
  ignoreEvent() {
    return false;
  }
}

/** `[ ]` / `[x]` as a box that can be ticked. */
export class CheckboxWidget extends WidgetType {
  constructor(readonly done: boolean) {
    super();
  }
  eq(other: CheckboxWidget) {
    return other.done === this.done;
  }
  toDOM(view: EditorView) {
    const el = document.createElement("span");
    el.className = styles.marker;
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = this.done;
    box.setAttribute("aria-label", "Done");
    box.addEventListener("change", () => {
      const at = view.posAtDOM(el) + 1; // inside the brackets
      view.dispatch({ changes: { from: at, to: at + 1, insert: this.done ? " " : "x" } });
    });
    el.append(box);
    return el;
  }
  ignoreEvent() {
    return true;
  }
}
