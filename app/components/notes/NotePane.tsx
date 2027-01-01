"use client";

import { useEffect, useRef, useState } from "react";
import Markdown from "@/components/reader/Markdown";
import { useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { ArrowIcon, CloseIcon, ExpandIcon } from "@/components/ui/icons";
import type { Note } from "@/types";
import { LinkedNotes } from "./LinkedNotes";
import { NoteMenu } from "./NoteMenu";
import { NoteRow } from "./NoteRow";
import { SourceLine } from "./SourceLine";
import styles from "./Notes.module.css";

/**
 * One open note as a card. Every card is the same height: long text fades out at the bottom, and
 * clicking it opens the full note to read or edit. Its trail is the cards on either side, so the
 * card itself lists only where the trail splits, and its links.
 */
export function NotePane({
  note,
  current = false,
  isOpen,
  onOpen,
  onOpenLinked,
  onExpand,
  onAddNext,
  onShowTrail,
  onClose,
  onChanged,
  onDelete,
}: {
  note: Note;
  /** The one that was asked for, among the rest of its trail. */
  current?: boolean;
  /** Whether a note is on screen beside this one. */
  isOpen: (id: string) => boolean;
  /** Follow the trail to a note. */
  onOpen: (id: string) => void;
  /** Open a linked note beside this one. */
  onOpenLinked: (id: string) => void;
  /** Open this one as a full page. */
  onExpand: () => void;
  onAddNext?: () => void;
  /** For a linked note, which is shown without its trail: go to it. */
  onShowTrail?: () => void;
  onClose?: () => void;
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
    <article className={styles.pane} data-current={current || undefined} aria-label={title}>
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
        <NoteMenu note={note} onAddNext={onAddNext} onChanged={onChanged} onDelete={onDelete} />
        {onClose && (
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
        )}
      </div>

      {/* A shortcut for the mouse; the button above does the same for everyone. */}
      <div
        className={styles.paneBody}
        onClickCapture={(e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          const link = (e.target as HTMLElement).closest<HTMLElement>("a[data-note-link]");
          if (!link) return;
          e.preventDefault(); // opens beside this card instead of on its own
          onOpenLinked(link.dataset.noteLink!);
        }}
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

      <div className={styles.around}>
        {onShowTrail && (
          <Button variant="ghost" size="sm" className={styles.groupAdd} onClick={onShowTrail}>
            <ArrowIcon size={14} />
            Show its trail
          </Button>
        )}
        {!onShowTrail && note.children.length > 1 && (
          <section className={styles.group}>
            <h3>The trail splits here</h3>
            <ul>
              {note.children.map((c) => (
                <NoteRow
                  key={c.id}
                  id={c.id}
                  title={c.title}
                  current={isOpen(c.id)}
                  onOpen={() => onOpen(c.id)}
                />
              ))}
            </ul>
          </section>
        )}
        <LinkedNotes note={note} isOpen={isOpen} onOpen={onOpenLinked} onChanged={onChanged} />
      </div>
    </article>
  );
}
