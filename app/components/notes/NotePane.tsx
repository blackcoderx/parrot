"use client";

import { useState } from "react";
import Link from "next/link";
import { sendJson } from "@/components/api";
import Markdown from "@/components/reader/Markdown";
import { useShell } from "@/components/shell/ShellContext";
import { Button, buttonClass } from "@/components/ui/Button";
import { Menu } from "@/components/ui/Menu";
import { ConfirmDialog } from "@/components/ui/Modal";
import {
  ArrowIcon,
  ClipIcon,
  CloseIcon,
  DotsIcon,
  FileIcon,
  LinkIcon,
  PencilIcon,
  PlusIcon,
} from "@/components/ui/icons";
import type { Note, NoteRef } from "@/types";
import { CardDialog } from "./CardDialog";
import { LinkDialog } from "./LinkDialog";
import styles from "./Notes.module.css";

/** One open note: its text, where it came from, and the notes around it. */
export function NotePane({
  note,
  isOpen,
  onOpen,
  onClose,
  onChanged,
  onDelete,
}: {
  note: Note;
  /** Whether a note is open beside this one. */
  isOpen: (id: string) => boolean;
  onOpen: (id: string) => void;
  onClose: () => void;
  /** Something about this note or its links changed. */
  onChanged: () => void;
  onDelete: () => void;
}) {
  const { subjects, writeNote } = useShell();
  const [linking, setLinking] = useState<{ link: Note["links"][number] | null } | null>(null);
  const [making, setMaking] = useState(false);
  const [made, setMade] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { source } = note;

  async function detach() {
    await sendJson(`/api/notes/${note.id}`, "PATCH", { detach: true }).catch(() => {});
    onChanged();
  }

  const row = (to: NoteRef, why?: string, edit?: () => void) => (
    <li key={to.id} className={styles.link} data-open={isOpen(to.id) || undefined}>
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
    <article className={styles.pane} aria-label={note.title}>
      <div className={styles.paneHead}>
        <span className={styles.paneSubject}>
          {subjects.find((s) => s.id === note.subject_id)?.name ?? "Unsorted"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          icon
          onClick={() => writeNote({ note, onSaved: onChanged })}
          aria-label="Edit note"
          title="Edit note"
        >
          <PencilIcon size={15} />
        </Button>
        <Menu.Root>
          <Menu.Trigger
            className={buttonClass({ variant: "ghost", size: "sm", icon: true })}
            aria-label="More for this note"
            title="More"
          >
            <DotsIcon />
          </Menu.Trigger>
          <Menu.Popup>
            {/* Every flashcard belongs to a PDF, so only a note from one can make them. */}
            {source?.document_id && (
              <Menu.Item onClick={() => setMaking(true)}>Make a flashcard</Menu.Item>
            )}
            {note.parent && <Menu.Item onClick={detach}>Start its own trail</Menu.Item>}
            <Menu.Item danger onClick={() => setConfirming(true)}>
              Delete
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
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

      <div className={styles.paneBody}>
        <h2 className={styles.paneTitle}>
          <Markdown inline>{note.title}</Markdown>
        </h2>
        {note.body && (
          <div className={styles.prose}>
            <Markdown>{note.body}</Markdown>
          </div>
        )}
        {source && (
          <SourceLine href={source.href}>
            {source.kind === "pdf" ? <FileIcon size={14} /> : <ClipIcon size={14} />}
            <span>{source.label}</span>
          </SourceLine>
        )}
        {made && (
          <p className={styles.context} role="status">
            Flashcard saved.
          </p>
        )}
      </div>

      <div className={styles.around}>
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
        <div className={styles.aroundActions}>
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
          <Button variant="ghost" size="sm" onClick={() => setLinking({ link: null })}>
            <LinkIcon size={14} />
            Link a note
          </Button>
        </div>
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
        {source?.href && " What it was made from stays."}
      </ConfirmDialog>
    </article>
  );
}

/** Where the note came from: a link while that still exists, otherwise just its name. */
function SourceLine({ href, children }: { href: string | null; children: React.ReactNode }) {
  return href ? (
    <Link href={href} className={styles.source} title="Open where this came from">
      {children}
    </Link>
  ) : (
    <span className={styles.source} title="No longer in your library">
      {children}
    </span>
  );
}
