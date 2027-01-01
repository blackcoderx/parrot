"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getJson } from "@/components/api";
import { PageHeader } from "@/components/shell/PageHeader";
import { useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { PlusIcon } from "@/components/ui/icons";
import type { Note, NoteSummary } from "@/types";
import { flushAll, forget } from "./autosave";
import { FullNote } from "./FullNote";
import { NoteList } from "./NoteList";
import { NotePane } from "./NotePane";
import { openIds } from "./open";
import styles from "./Notes.module.css";

const notesHref = (ids: string[], full?: string) =>
  ids.length ? `/notes?open=${ids.join(",")}${full ? `&full=${full}` : ""}` : "/notes";

/**
 * Linked notes. The list is every note as an outline of trails. Opening one shows it on its own;
 * following a link opens the next beside it, so the way you came stays in view (`?open=a,b,c`,
 * so Back steps through it). Notes that no longer fit fold into spines on the left. `&full=b`
 * shows one of them as a full page, to read and edit.
 */
export function NotesPage({
  initialNotes,
  initialOpen,
}: {
  initialNotes: NoteSummary[];
  initialOpen: Note[];
}) {
  const { subjects, reload, writeNote } = useShell();
  const params = useSearchParams();
  const open = openIds(params.get("open"));
  const full = open.find((id) => id === params.get("full"));

  const [notes, setNotes] = useState(initialNotes);
  // Opened notes by id; null for one that isn't there (an old link).
  const [loaded, setLoaded] = useState<Record<string, Note | null>>(() => byId(initialOpen));
  const [seen, setSeen] = useState({ initialNotes, initialOpen });
  if (seen.initialNotes !== initialNotes) {
    // router.refresh() brought fresh props.
    setSeen({ initialNotes, initialOpen });
    setNotes(initialNotes);
    setLoaded((prev) => ({ ...prev, ...byId(initialOpen) }));
  }

  const merge = (found: Record<string, Note | null>) =>
    setLoaded((prev) => ({ ...prev, ...found }));

  const missing = open.filter((id) => loaded[id] === undefined).join(",");
  useEffect(() => {
    if (missing) fetchNotes(missing.split(",")).then(merge);
  }, [missing]);

  /** After a change: notes name each other, so fetch everything on screen again. */
  async function refresh() {
    await flushAll();
    fetchNotes(open).then(merge);
    getJson<NoteSummary[]>("/api/notes")
      .then(setNotes)
      .catch(() => {});
    reload();
  }

  // Coming back from a full note, which may have been edited.
  const onLeaveFull = useEffectEvent(refresh);
  useEffect(() => {
    if (full) return () => void onLeaveFull();
  }, [full]);

  const go = (ids: string[], fullId?: string) =>
    window.history.pushState(null, "", notesHref(ids, fullId));

  /** Open a note from the pane at `from`; one that's already open is gone back to. */
  function openFrom(from: number, id: string, asFull = false) {
    const at = open.indexOf(id);
    const ids = at >= 0 ? open.slice(0, at + 1) : [...open.slice(0, from + 1), id];
    go(ids, asFull ? id : undefined);
  }

  async function remove(id: string) {
    const res = await fetch(`/api/notes/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return;
    forget(id);
    const left = open.filter((o) => o !== id);
    // Replaced, not pushed, so Back doesn't return to a note that's gone.
    window.history.replaceState(null, "", notesHref(left));
    fetchNotes(left).then(merge);
    setNotes(await getJson<NoteSummary[]>("/api/notes").catch(() => notes));
    reload();
  }

  // After following a link low down a long note, show the top of the one it opened.
  const trayRef = useRef<HTMLDivElement>(null);
  const shown = open.flatMap((id) => loaded[id] ?? []);
  const last = shown.at(-1)?.id;
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) trayRef.current?.scrollIntoView({ block: "nearest" });
    first.current = false;
  }, [last]);

  const newNote = (
    <Button variant="solid" onClick={() => writeNote({ onSaved: (n) => !n.inbox && go([n.id]) })}>
      <PlusIcon />
      New note
    </Button>
  );

  if (full) {
    return (
      <FullNote
        key={full}
        id={full}
        onOpen={(id) => openFrom(open.indexOf(full), id, true)}
        onBack={() => go(open)}
        onDelete={() => remove(full)}
      />
    );
  }

  if (open.length > 0) {
    return (
      <>
        <PageHeader title="Notes">
          <Button onClick={() => go([])}>All notes</Button>
          {newNote}
        </PageHeader>
        {shown.length === 0 ? (
          !missing && (
            <div className={styles.page}>
              <p className={styles.empty}>That note isn&apos;t here any more.</p>
            </div>
          )
        ) : (
          <div className={styles.tray} ref={trayRef}>
            {shown.map((note) => (
              <div key={note.id} className={styles.slot}>
                <button
                  className={styles.spine}
                  onClick={() => go(open.slice(0, open.indexOf(note.id) + 1))}
                  aria-label={`Back to ${note.title || "quick thought"}`}
                >
                  <span>{note.title || "Quick thought"}</span>
                </button>
                <NotePane
                  note={note}
                  isOpen={(id) => open.includes(id)}
                  onOpen={(id) => openFrom(open.indexOf(note.id), id)}
                  onExpand={() => go(open, note.id)}
                  onClose={() => go(open.filter((id) => id !== note.id))}
                  onChanged={refresh}
                  onDelete={() => remove(note.id)}
                />
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Notes"
        subtitle="One idea each, in your own words, linked to the ideas around it."
      >
        {newNote}
      </PageHeader>
      <div className={styles.page}>
        {notes.length === 0 ? (
          <p className={styles.empty}>
            No notes yet. Write one, or turn something in your Inbox into one.
          </p>
        ) : (
          <NoteList notes={notes} subjects={subjects} />
        )}
      </div>
    </>
  );
}

/** The notes with these ids; null for one that isn't there. */
async function fetchNotes(ids: string[]): Promise<Record<string, Note | null>> {
  const found = await Promise.all(
    ids.map((id) => getJson<Note>(`/api/notes/${id}`).catch(() => null)),
  );
  return Object.fromEntries(ids.map((id, i) => [id, found[i]]));
}

function byId(notes: Note[]): Record<string, Note> {
  return Object.fromEntries(notes.map((n) => [n.id, n]));
}
