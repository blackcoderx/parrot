"use client";

import { useEffect, useRef, useState } from "react";
import Markdown from "@/components/reader/Markdown";
import { useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { CloseIcon, ExpandIcon } from "@/components/ui/icons";
import type { Note } from "@/types";
import { NoteAround, SourceLine } from "./NoteAround";
import { NoteMenu } from "./NoteMenu";
import styles from "./Notes.module.css";

/**
 * One open note as a card. Every card is the same height: long text fades out at the bottom, and
 * clicking it opens the full note to read or edit. The notes around it always stay in view.
 */
export function NotePane({
  note,
  isOpen,
  onOpen,
  onExpand,
  onClose,
  onChanged,
  onDelete,
}: {
  note: Note;
  /** Whether a note is open beside this one. */
  isOpen: (id: string) => boolean;
  onOpen: (id: string) => void;
  /** Open this one as a full page. */
  onExpand: () => void;
  onClose: () => void;
  /** Something about this note or its links changed. */
  onChanged: () => void;
  onDelete: () => void;
}) {
  const { subjects } = useShell();
  const title = note.title || "Quick thought";

  const textRef = useRef<HTMLDivElement>(null);
  const [clipped, setClipped] = useState(false);
  useEffect(() => {
    const box = textRef.current!;
    const text = box.firstElementChild as HTMLElement;
    // Not `scrollHeight`, which also counts a formula poking out below the last line.
    const observer = new ResizeObserver(() => setClipped(text.offsetHeight > box.clientHeight + 1));
    observer.observe(box);
    observer.observe(text);
    return () => observer.disconnect();
  }, [note.body]);

  return (
    <article className={styles.pane} aria-label={title}>
      <div className={styles.paneHead}>
        <span className={styles.paneSubject}>
          {subjects.find((s) => s.id === note.subject_id)?.name ?? "Unsorted"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          icon
          onClick={onExpand}
          aria-label="Open full note"
          title="Read or edit the full note"
        >
          <ExpandIcon size={15} />
        </Button>
        <NoteMenu note={note} onChanged={onChanged} onDelete={onDelete} />
        <Button
          variant="ghost"
          size="sm"
          icon
          onClick={onClose}
          aria-label="Close note"
          title="Close note"
        >
          <CloseIcon />
        </Button>
      </div>

      {/* A shortcut for the mouse; the button above does the same for everyone. */}
      <div
        className={styles.paneBody}
        onClick={(e) => {
          const onLink = (e.target as HTMLElement).closest("a, button");
          if (!onLink && window.getSelection()?.isCollapsed !== false) onExpand();
        }}
      >
        <h2 className={styles.paneTitle}>
          <Markdown inline>{title}</Markdown>
        </h2>
        <div ref={textRef} className={styles.paneText} data-clipped={clipped || undefined}>
          {note.body ? (
            <div className={styles.prose}>
              <Markdown breaks>{note.body}</Markdown>
            </div>
          ) : (
            <p className={styles.context}>Nothing written yet. Click to add to it.</p>
          )}
        </div>
        {clipped && (
          <button className={styles.more} onClick={onExpand}>
            Read more
          </button>
        )}
        {note.source && <SourceLine source={note.source} />}
      </div>

      <NoteAround note={note} isOpen={isOpen} onOpen={onOpen} onChanged={onChanged} />
    </article>
  );
}
