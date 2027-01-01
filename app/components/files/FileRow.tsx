"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useShell } from "@/components/shell/ShellContext";
import { TrashIcon } from "@/components/TrashIcon";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { TextInput } from "@/components/ui/TextInput";
import { PencilIcon } from "@/components/ui/icons";
import { MoveMenu } from "./MoveMenu";
import type { FileDoc } from "./useFiles";
import styles from "./Files.module.css";

/** One PDF: open it, rename it in place, move it to a subject, or remove it (after confirming). */
export function FileRow({
  doc,
  showSubject = false,
  onRename,
  onMove,
  onRemove,
}: {
  doc: FileDoc;
  /** Name its subject after the title. */
  showSubject?: boolean;
  onRename: (title: string) => void;
  onMove: (subjectId: string | null) => void;
  onRemove: () => void;
}) {
  const { subjects } = useShell();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const subject = showSubject ? subjects.find((s) => s.id === doc.subject_id) : undefined;

  if (editing) {
    return (
      <li className={styles.row}>
        <TitleInput
          defaultValue={doc.title}
          onDone={(title) => {
            setEditing(false);
            if (title && title !== doc.title) onRename(title);
          }}
        />
      </li>
    );
  }

  return (
    <li className={styles.row}>
      <Link className={styles.open} href={`/read/${doc.id}`}>
        <span className={styles.title}>{doc.title}</span>
        {subject && <span className={styles.subject}>{subject.name}</span>}
      </Link>

      {/* One slot at the right edge: the reading progress, which flips over on hover (or
          keyboard focus) like a card to reveal the actions on its back. */}
      <div className={styles.side}>
        <div className={styles.flip}>
          <span className={`${styles.face} ${styles.front}`} title="Last page read">
            {progress(doc)}
          </span>
          <div className={`${styles.face} ${styles.back}`}>
            <Button
              variant="ghost"
              size="sm"
              icon
              onClick={() => setEditing(true)}
              aria-label={`Rename ${doc.title}`}
              title="Rename"
            >
              <PencilIcon size={14} />
            </Button>
            <MoveMenu
              title={doc.title}
              current={doc.subject_id}
              subjects={subjects}
              onMove={onMove}
            />
            <Button
              variant="ghost"
              size="sm"
              icon
              data-danger=""
              onClick={() => setConfirming(true)}
              aria-label={`Remove ${doc.title}`}
              title="Remove"
            >
              <TrashIcon />
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Remove “${doc.title}”?`}
        onConfirm={onRemove}
      >
        This permanently deletes the file along with its highlights and AI conversations.
      </ConfirmDialog>
    </li>
  );
}

/** "p. 4 / 15", or "" for a file that hasn't been opened yet. */
export function progress(doc: FileDoc): string {
  return doc.page_count === null ? "" : `p. ${doc.last_page} / ${doc.page_count}`;
}

/** Enter or leaving the box saves (`onDone(trimmed)`, null when empty); Escape cancels. */
function TitleInput({
  defaultValue,
  onDone,
}: {
  defaultValue: string;
  onDone: (value: string | null) => void;
}) {
  // Enter/Escape end the edit and unmount the input, which may also fire blur — commit once.
  const finished = useRef(false);

  function finish(value: string | null) {
    if (finished.current) return;
    finished.current = true;
    onDone(value?.trim() || null);
  }

  return (
    <TextInput
      className={styles.input}
      defaultValue={defaultValue}
      maxLength={200}
      aria-label="File name"
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(e.currentTarget.value);
        else if (e.key === "Escape") finish(null);
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
    />
  );
}
