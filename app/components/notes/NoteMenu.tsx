"use client";

import { useState } from "react";
import { sendJson } from "@/components/api";
import { buttonClass } from "@/components/ui/Button";
import { Menu } from "@/components/ui/Menu";
import { ConfirmDialog } from "@/components/ui/Modal";
import { DotsIcon } from "@/components/ui/icons";
import type { Note } from "@/types";
import { CardDialog } from "./CardDialog";
import styles from "./Notes.module.css";

/** A note's "…" menu: add to its trail, make a flashcard, start its own trail, delete. */
export function NoteMenu({
  note,
  onAddNext,
  onChanged,
  onDelete,
}: {
  note: Note;
  /** Write a note that follows this one; left out where there's a button for it. */
  onAddNext?: () => void;
  onChanged: () => void;
  onDelete: () => void;
}) {
  const [making, setMaking] = useState(false);
  const [made, setMade] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function detach() {
    await sendJson(`/api/notes/${note.id}`, "PATCH", { detach: true }).catch(() => {});
    onChanged();
  }

  return (
    <>
      {made && (
        <span className={styles.status} role="status">
          Flashcard saved
        </span>
      )}
      <Menu.Root>
        <Menu.Trigger
          className={buttonClass({ variant: "ghost", size: "sm", icon: true })}
          aria-label="More for this note"
          title="More"
        >
          <DotsIcon />
        </Menu.Trigger>
        <Menu.Popup>
          {onAddNext && <Menu.Item onClick={onAddNext}>Add a note after this</Menu.Item>}
          {/* Every flashcard belongs to a PDF, so only a note from one can make them. */}
          {note.source?.document_id && (
            <Menu.Item onClick={() => setMaking(true)}>Make a flashcard</Menu.Item>
          )}
          {note.parent && <Menu.Item onClick={detach}>Start its own trail</Menu.Item>}
          <Menu.Item danger onClick={() => setConfirming(true)}>
            Delete
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>

      {making && (
        <CardDialog
          note={note}
          onClose={() => setMaking(false)}
          onSaved={() => {
            setMaking(false);
            setMade(true);
          }}
        />
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this note?"
        confirmLabel="Delete"
        onConfirm={onDelete}
      >
        This permanently deletes the note and its links.
        {note.children.length > 0 &&
          (note.parent
            ? " Notes that continue it will continue the one before it."
            : " Notes that continue it will start their own trails.")}
        {note.source?.href && " What it was made from stays."}
      </ConfirmDialog>
    </>
  );
}
