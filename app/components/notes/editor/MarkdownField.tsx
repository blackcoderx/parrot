"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { EditorView, drawSelection, keymap, placeholder as placeholderText } from "@codemirror/view";
import { formatting } from "./formatting";
import { livePreview } from "./livePreview";
import { mathSyntax } from "./math";
import { type NoteLinking, wikiLinks } from "./wikiLinks";
import styles from "./Editor.module.css";

export interface MarkdownFieldHandle {
  focus: () => void;
}

/**
 * A box for writing Markdown + LaTeX that formats as you type (see livePreview.ts); the text stays
 * plain Markdown. It keeps its own text after `defaultValue`: to load something else, give it a
 * new `key`. Import it lazily, as it brings CodeMirror with it.
 */
export default function MarkdownField({
  ref,
  defaultValue,
  onChange,
  placeholder = "",
  label,
  links,
  autoFocus = false,
  className,
}: {
  ref?: React.Ref<MarkdownFieldHandle>;
  defaultValue: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label: string;
  /** Typing `[[` links other notes. */
  links?: NoteLinking;
  /** Start with the cursor at the end of the text, without scrolling to it. */
  autoFocus?: boolean;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView>(null);
  const [initial] = useState({ defaultValue, placeholder, label, autoFocus });
  const changed = useEffectEvent(onChange);
  const linking = useEffectEvent(() => links);

  useEffect(() => {
    const host = hostRef.current!;
    // In a window, suggestions must be inside it: a click elsewhere closes the window.
    const around = host.closest<HTMLElement>("[role=dialog]") ?? document.body;
    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: initial.defaultValue,
        selection: { anchor: initial.autoFocus ? initial.defaultValue.length : 0 },
        extensions: [
          history(),
          drawSelection(),
          EditorState.allowMultipleSelections.of(false),
          EditorView.lineWrapping,
          markdown({
            base: markdownLanguage,
            extensions: [mathSyntax],
            completeHTMLTags: false,
            pasteURLAsLink: false, // formatting.ts does, and moves the cursor past the link
          }),
          // Ctrl/⌘+Enter belongs to the window around it (Save).
          keymap.of([...defaultKeymap.filter((k) => k.key !== "Mod-Enter"), ...historyKeymap]),
          livePreview,
          formatting,
          wikiLinks(() => linking(), around),
          placeholderText(initial.placeholder),
          EditorView.contentAttributes.of({
            "aria-label": initial.label,
            spellcheck: "true",
            autocorrect: "on",
            autocapitalize: "sentences",
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) changed(update.state.doc.toString());
          }),
        ],
      }),
    });
    viewRef.current = view;
    if (initial.autoFocus) view.focus();
    return () => view.destroy();
  }, [initial]);

  useImperativeHandle(ref, () => ({ focus: () => viewRef.current?.focus() }), []);

  return <div ref={hostRef} className={`${styles.field} ${className ?? ""}`} />;
}
