"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { LinkIcon } from "@/components/ui/icons";
import type { Note } from "@/types";
import { LinkDialog } from "./LinkDialog";
import { NoteRow } from "./NoteRow";
import styles from "./Notes.module.css";

/** The notes a note is linked to, each with why, and a button to link another. */
export function LinkedNotes({
  note,
  isOpen,
  explain = false,
  onOpen,
  onChanged,
}: {
  note: Note;
  /** Whether a note is already on screen. */
  isOpen?: (id: string) => boolean;
  /** Say what links are for while there are none. */
  explain?: boolean;
  onOpen: (id: string) => void;
  onChanged: () => void;
}) {
  const [linking, setLinking] = useState<{ link: Note["links"][number] | null } | null>(null);

  return (
    <section className={styles.group}>
      {(note.links.length > 0 || explain) && <h3>Linked notes</h3>}
      {note.links.length > 0 ? (
        <ul>
          {note.links.map((l) => (
            <NoteRow
              key={l.id}
              id={l.id}
              title={l.title}
              why={l.why}
              current={isOpen?.(l.id)}
              onOpen={() => onOpen(l.id)}
              onEdit={() => setLinking({ link: l })}
            />
          ))}
        </ul>
      ) : (
        explain && (
          <p className={styles.hint}>
            Ideas from anywhere that connect to this one. Type [[ while writing to link one.
          </p>
        )
      )}
      <Button
        variant="ghost"
        size="sm"
        className={styles.groupAdd}
        onClick={() => setLinking({ link: null })}
      >
        <LinkIcon size={14} />
        Link a note
      </Button>
      {linking && (
        <LinkDialog
          note={note}
          link={linking.link}
          onClose={() => setLinking(null)}
          onChanged={() => {
            setLinking(null);
            onChanged();
          }}
        />
      )}
    </section>
  );
}
