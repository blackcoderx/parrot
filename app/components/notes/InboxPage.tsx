"use client";

import { useState } from "react";
import Link from "next/link";
import { getJson, sendJson } from "@/components/api";
import { formatDay } from "@/components/clips/links";
import Markdown from "@/components/reader/Markdown";
import { PageHeader } from "@/components/shell/PageHeader";
import { useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Modal";
import { PlusIcon } from "@/components/ui/icons";
import type { InboxItem, Note } from "@/types";
import styles from "./Notes.module.css";

/** What became of an item sorted on this visit; it stays as one line until you leave. */
type Done = { noteId: string } | "dismissed";

/**
 * Quick thoughts, notes written in PDFs, and web clips, until each is turned into a linked note
 * or dismissed. Dismissing only takes a PDF note or clip off this list; a quick thought lives
 * nowhere else, so it's deleted instead.
 */
export function InboxPage({ initialItems }: { initialItems: InboxItem[] }) {
  const { subjects, reload, writeNote } = useShell();
  const [items, setItems] = useState(initialItems);
  const [done, setDone] = useState<Record<string, Done>>({});
  const [deleting, setDeleting] = useState<InboxItem | null>(null);

  const mark = (id: string, state: Done | null) =>
    setDone((prev) => {
      const next = { ...prev };
      if (state) next[id] = state;
      else delete next[id];
      return next;
    });

  async function setDismissed(item: InboxItem, dismissed: boolean) {
    const res = await sendJson("/api/inbox", "POST", {
      kind: item.kind,
      id: item.id,
      dismissed,
    }).catch(() => null);
    if (!res?.ok) return;
    mark(item.id, dismissed ? "dismissed" : null);
    reload();
  }

  async function turnIntoNote(item: InboxItem) {
    const onSaved = (note: Note) => {
      if (!note.inbox) return mark(item.id, { noteId: note.id });
      // Still a quick thought: show what it says now.
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, text: note.body, subject_id: note.subject_id } : i,
        ),
      );
    };
    if (item.kind !== "thought") return writeNote({ from: item, onSaved });
    const note = await getJson<Note>(`/api/notes/${item.id}`).catch(() => null);
    if (note) writeNote({ note, onSaved });
  }

  async function remove(item: InboxItem) {
    const res = await fetch(`/api/notes/${item.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return;
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    reload();
  }

  return (
    <>
      <PageHeader
        title="Inbox"
        subtitle="Quick thoughts, notes from your PDFs, and web clips. Turn the good ones into notes."
      >
        <Button
          variant="solid"
          onClick={() =>
            writeNote({
              onSaved: () =>
                getJson<InboxItem[]>("/api/inbox")
                  .then((fresh) =>
                    setItems((prev) => [
                      ...fresh.filter((f) => !prev.some((p) => p.id === f.id)),
                      ...prev,
                    ]),
                  )
                  .catch(() => {}),
            })
          }
        >
          <PlusIcon />
          New note
        </Button>
      </PageHeader>

      <div className={styles.page}>
        {items.length === 0 && (
          <p className={styles.empty}>
            Nothing to sort. Notes you write while reading and pages you clip will show up here.
          </p>
        )}
        <ul className={styles.inbox}>
          {items.map((item) => {
            const state = done[item.id];
            if (state) {
              return (
                <li key={item.id} className={styles.sorted} role="status">
                  {state === "dismissed" ? (
                    <>
                      Dismissed.
                      <Button size="sm" variant="ghost" onClick={() => setDismissed(item, false)}>
                        Undo
                      </Button>
                    </>
                  ) : (
                    <>
                      Turned into a note.
                      <Link href={`/notes?open=${state.noteId}`}>Open it</Link>
                    </>
                  )}
                </li>
              );
            }
            return (
              <li key={item.id} className={styles.inboxItem}>
                {item.quote && <blockquote className={styles.quote}>{item.quote}</blockquote>}
                {item.text && (
                  <div className={styles.prose}>
                    <Markdown breaks>{item.text}</Markdown>
                  </div>
                )}
                <p className={styles.context}>
                  {item.source ? (
                    <Link href={item.source.href}>{item.source.label}</Link>
                  ) : (
                    "Quick thought"
                  )}
                  {` · ${subjects.find((s) => s.id === item.subject_id)?.name ?? "Unsorted"}`}
                  {` · ${formatDay(item.created_at)}`}
                </p>
                <div className={styles.inboxActions}>
                  <Button size="sm" onClick={() => turnIntoNote(item)}>
                    Turn into a note
                  </Button>
                  {item.kind === "thought" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      data-danger=""
                      onClick={() => setDeleting(item)}
                    >
                      Delete
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setDismissed(item, true)}>
                      Dismiss
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this thought?"
        confirmLabel="Delete"
        onConfirm={() => deleting && remove(deleting)}
      >
        It isn&apos;t kept anywhere else.
      </ConfirmDialog>
    </>
  );
}
