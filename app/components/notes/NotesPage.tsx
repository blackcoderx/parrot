"use client";

import { Fragment, useEffect, useEffectEvent, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getJson } from "@/components/api";
import { PageHeader } from "@/components/shell/PageHeader";
import { useShell } from "@/components/shell/ShellContext";
import { Button, buttonClass } from "@/components/ui/Button";
import { Menu } from "@/components/ui/Menu";
import { ArrowIcon, DotsIcon, LinkIcon, PlusIcon } from "@/components/ui/icons";
import type { Note, NoteSummary } from "@/types";
import { flushAll, forget } from "./autosave";
import { FullNote } from "./FullNote";
import { NoteList } from "./NoteList";
import { NotePane } from "./NotePane";
import { pathThrough } from "./trails";
import styles from "./Notes.module.css";

interface Shown {
  /** The note asked for; its whole trail is shown around it. */
  open: string;
  /** A note linked to it, shown next to it. */
  beside?: string | null;
  /** One of them as a full page. */
  full?: string | null;
}

function notesHref(shown: Shown | null): string {
  if (!shown) return "/notes";
  const { open, beside, full } = shown;
  return `/notes?open=${open}${beside ? `&beside=${beside}` : ""}${full ? `&full=${full}` : ""}`;
}

/**
 * Linked notes. The list is every note as an outline of trails. Opening one (`?open=a`) lays its
 * whole trail out as cards, side by side and in order; where the trail splits, one way is shown
 * and the card offers the others. A linked note opens next to the card it was opened from
 * (`&beside=b`), and `&full=a` shows one as a full page, to read and edit. It's all in the
 * address, so Back steps through it.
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
  const open = params.get("open");
  const beside = params.get("beside");
  const full = params.get("full");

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

  const path = open ? pathThrough(notes, open) : [];
  const ids = beside && !path.includes(beside) ? [...path, beside] : path;

  const merge = (found: Record<string, Note | null>) =>
    setLoaded((prev) => ({ ...prev, ...found }));

  const missing = ids.filter((id) => loaded[id] === undefined).join(",");
  useEffect(() => {
    if (missing) fetchNotes(missing.split(",")).then(merge);
  }, [missing]);

  /**
   * After a change: notes name each other, so fetch everything on screen again, and forget the
   * rest until it's shown.
   */
  async function refresh() {
    await flushAll();
    fetchNotes(ids).then(setLoaded);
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

  const go = (shown: Shown | null) => window.history.pushState(null, "", notesHref(shown));

  /** Write a note that follows `parent`, then show it: in its trail, or as a full page. */
  const addNext = (parent: Note, asFull = false) =>
    writeNote({
      parent,
      onSaved: (next) => {
        void refresh();
        go({ open: next.id, full: asFull ? next.id : null });
      },
    });

  async function remove(note: Note) {
    const res = await fetch(`/api/notes/${note.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return;
    forget(note.id);
    // The rest of its trail stays open. Replaced, not pushed, so Back doesn't lead to a note
    // that's gone.
    const left = open === note.id ? (note.parent ?? note.children[0])?.id : open;
    const shown = left ? { open: left, beside: beside === note.id ? null : beside } : null;
    window.history.replaceState(null, "", notesHref(shown));
    await refresh();
  }

  // Bring the note that was asked for, or the one opened beside it, into view.
  const trayRef = useRef<HTMLDivElement>(null);
  const target = beside ?? open;
  const ready = !!target && !!loaded[target];
  useEffect(() => {
    if (!ready || full) return;
    trayRef.current
      ?.querySelector(`[data-note="${CSS.escape(target)}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [target, ready, full]);

  if (open && full) {
    return (
      <FullNote
        key={full}
        id={full}
        notes={notes}
        onOpen={(id) => go({ open: id, full: id })}
        onAddNext={(note) => addNext(note, true)}
        onBack={() => go({ open, beside })}
        onChanged={refresh}
        onDelete={() => {
          const note = loaded[full];
          if (note) void remove(note);
          else void getJson<Note>(`/api/notes/${full}`).then(remove, () => {});
        }}
      />
    );
  }

  const newNote = (
    <Button
      variant="solid"
      onClick={() => writeNote({ onSaved: (n) => !n.inbox && go({ open: n.id }) })}
    >
      <PlusIcon />
      New note
    </Button>
  );

  if (open) {
    const trail = path.flatMap((id) => loaded[id] ?? []);
    const linked = beside && !path.includes(beside) ? loaded[beside] : null;
    const last = trail.at(-1);
    const isOpen = (id: string) => ids.includes(id);
    const shared = (note: Note) => ({
      note,
      isOpen,
      onOpen: (id: string) => go({ open: id }),
      onExpand: () => go({ open, beside, full: note.id }),
      onChanged: refresh,
      onDelete: () => remove(note),
    });

    return (
      <>
        <PageHeader title="Notes">
          <Button onClick={() => go(null)}>All notes</Button>
          {newNote}
        </PageHeader>
        {trail.length === 0 ? (
          !missing && (
            <div className={styles.page}>
              <p className={styles.empty}>That note isn&apos;t here any more.</p>
            </div>
          )
        ) : (
          <div className={styles.tray} ref={trayRef}>
            {trail.map((note, i) => (
              <Fragment key={note.id}>
                {i > 0 && <Joint icon={<ArrowIcon size={16} />} />}
                <div className={styles.slot} data-note={note.id}>
                  <NotePane
                    {...shared(note)}
                    current={note.id === open && trail.length > 1}
                    onOpenLinked={(id) => go(isOpen(id) ? { open: id } : { open: note.id, beside: id })}
                    onAddNext={note.inbox ? undefined : () => addNext(note)}
                  />
                </div>
                {linked && note.id === open && (
                  <>
                    <Joint icon={<LinkIcon size={16} />} />
                    <div className={styles.slot} data-note={linked.id}>
                      <NotePane
                        {...shared(linked)}
                        onOpenLinked={(id) =>
                          go(isOpen(id) ? { open: id } : { open: linked.id, beside: id })
                        }
                        onShowTrail={() => go({ open: linked.id })}
                        onClose={() => go({ open })}
                      />
                    </div>
                  </>
                )}
              </Fragment>
            ))}
            {last && !last.inbox && (
              <button className={styles.addNext} onClick={() => addNext(last)}>
                <PlusIcon size={18} />
                Add the next note
              </button>
            )}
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
        {notes.length > 0 && (
          <Menu.Root>
            <Menu.Trigger
              className={buttonClass({ variant: "ghost", icon: true })}
              aria-label="More for your notes"
              title="More"
            >
              <DotsIcon />
            </Menu.Trigger>
            <Menu.Popup>
              <Menu.Item onClick={download}>Export as Markdown</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        )}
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

/** Every note as Markdown files, in a zip. */
async function download() {
  await flushAll();
  const a = document.createElement("a");
  a.href = "/api/notes/export";
  a.download = "";
  a.click();
}

/** What joins two cards: an arrow along the trail, or a link. */
function Joint({ icon }: { icon: React.ReactNode }) {
  return (
    <span className={styles.joint} aria-hidden>
      {icon}
    </span>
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
