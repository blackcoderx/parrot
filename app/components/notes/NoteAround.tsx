"use client";

import { useState } from "react";
import Link from "next/link";
import Markdown from "@/components/reader/Markdown";
import { useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { ArrowIcon, ClipIcon, FileIcon, LinkIcon, PencilIcon, PlusIcon } from "@/components/ui/icons";
import type { Note, NoteRef, NoteSource } from "@/types";
import { LinkDialog } from "./LinkDialog";
import styles from "./Notes.module.css";

/** The notes around one: what it continues, what continues it, and its links, with ways to add. */
export function NoteAround({
  note,
  isOpen,
  onOpen,
  onChanged,
}: {
  note: Note;
  /** Whether a note is open beside this one. */
  isOpen?: (id: string) => boolean;
  onOpen: (id: string) => void;
  /** Its links or the notes after it changed. */
  onChanged: () => void;
}) {
  const { writeNote } = useShell();
  const [linking, setLinking] = useState<{ link: Note["links"][number] | null } | null>(null);

  const row = (to: NoteRef, why?: string, edit?: () => void) => (
    <li key={to.id} className={styles.link} data-open={isOpen?.(to.id) || undefined}>
      <button className={styles.linkMain} onClick={() => onOpen(to.id)}>
        <span className={styles.linkText}>
          <span className={styles.linkTitle}>
            <Markdown inline>{to.title}</Markdown>
          </span>
          {why && <span className={styles.linkWhy}>{why}</span>}
        </span>
        <ArrowIcon size={14} />
      </button>
      {edit && (
        <Button
          variant="ghost"
          size="sm"
          icon
          className={styles.linkEdit}
          onClick={edit}
          aria-label={`Edit link to ${to.title}`}
          title="Edit link"
        >
          <PencilIcon size={14} />
        </Button>
      )}
    </li>
  );

  return (
    <div className={styles.around}>
      <div className={styles.aroundLists}>
        {note.parent && (
          <section>
            <h3>Continues from</h3>
            <ul>{row(note.parent)}</ul>
          </section>
        )}
        {note.children.length > 0 && (
          <section>
            <h3>Continued by</h3>
            <ul>{note.children.map((c) => row(c))}</ul>
          </section>
        )}
        {note.links.length > 0 && (
          <section>
            <h3>Linked notes</h3>
            <ul>{note.links.map((l) => row(l, l.why, () => setLinking({ link: l })))}</ul>
          </section>
        )}
      </div>
      <div className={styles.aroundActions}>
        {/* A quick thought has to become a note before others can follow it. */}
        {!note.inbox && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              writeNote({
                parent: note,
                onSaved: (next) => {
                  onChanged();
                  onOpen(next.id);
                },
              })
            }
          >
            <PlusIcon size={14} />
            Continue
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={() => setLinking({ link: null })}>
          <LinkIcon size={14} />
          Link a note
        </Button>
      </div>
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
    </div>
  );
}

/** Where the note came from: a link while that still exists, otherwise just its name. */
export function SourceLine({ source }: { source: NoteSource }) {
  const content = (
    <>
      {source.kind === "pdf" ? <FileIcon size={14} /> : <ClipIcon size={14} />}
      <span>{source.label}</span>
    </>
  );
  return source.href ? (
    <Link href={source.href} className={styles.source} title="Open where this came from">
      {content}
    </Link>
  ) : (
    <span className={styles.source} title="No longer in your library">
      {content}
    </span>
  );
}
