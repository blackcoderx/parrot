"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { PageHeader } from "@/components/shell/PageHeader";
import { useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { PlusIcon } from "@/components/ui/icons";
import type { Note, NoteSummary } from "@/types";
import { edit, flush, hasUnsaved, latestNote, useSaveStatus } from "./autosave";
import type { MarkdownFieldHandle } from "./editor/MarkdownField";
import { LinkedNotes } from "./LinkedNotes";
import { NoteMenu } from "./NoteMenu";
import { linkedIds } from "./noteLinks";
import { NoteRow } from "./NoteRow";
import { SourceLine } from "./SourceLine";
import { SubjectPicker } from "./SubjectPicker";
import { wholeTrail } from "./trails";
import styles from "./Notes.module.css";

const MarkdownField = dynamic(() => import("./editor/MarkdownField"), { ssr: false });

/**
 * A note as a full page, to read and to write: what you type is formatted as you go and saves by
 * itself. Beside it: what it was made from, its whole trail, and its links. Give it `key={id}`.
 */
export function FullNote({
  id,
  notes,
  onOpen,
  onAddNext,
  onBack,
  onChanged,
  onDelete,
}: {
  id: string;
  /** Every note, to find its trail in. */
  notes: NoteSummary[];
  /** Go to another note, as a full page too. */
  onOpen: (id: string) => void;
  /** Write a note that follows this one. */
  onAddNext: (note: Note) => void;
  /** Back to the cards. */
  onBack: () => void;
  /** Its links or trail changed. */
  onChanged: () => void;
  onDelete: () => void;
}) {
  const { subjects, reload: reloadSidebar } = useShell();
  // Always fetched afresh, never from a cached page: saving over newer text would lose it.
  const [note, setNote] = useState<Note | null | undefined>();
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState<string | null>(null);
  // The editor keeps its own text, so loading another copy means a new editor.
  const [text, setText] = useState({ version: 0, body: "", focus: false });
  const bodyRef = useRef("");
  const fieldRef = useRef<MarkdownFieldHandle>(null);
  const status = useSaveStatus(id);

  const receive = useEffectEvent((fresh: Note | null) => {
    setNote(fresh);
    // Typing carried on while it loaded: what's here is newer.
    if (!fresh || (note && hasUnsaved(id))) return;
    if (!note || title.trim() !== fresh.title) setTitle(fresh.title);
    setSubjectId(fresh.subject_id);
    if (!note || bodyRef.current.trim() !== fresh.body.trim()) {
      bodyRef.current = fresh.body;
      // Ready to write in when it opens; after that, only if it was being written in.
      const focus = !note || !!document.activeElement?.closest(".cm-editor");
      setText((prev) => ({ version: prev.version + 1, body: fresh.body, focus }));
    }
  });

  // `reloads` asks for it again, after its links change or the window is returned to (it may have
  // been edited in another one).
  const [reloads, setReloads] = useState(0);
  function changed() {
    setReloads((n) => n + 1);
    onChanged();
  }
  useEffect(() => {
    void latestNote(id).then((fresh) => receive(fresh));
  }, [id, reloads]);
  useEffect(() => {
    const onFocus = () => setReloads((n) => n + 1);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      void flush(id);
    };
  }, [id]);

  const back = <Button onClick={onBack}>Back to cards</Button>;

  if (!note) {
    return (
      <>
        <PageHeader title="Notes">{back}</PageHeader>
        {note === null && (
          <div className={styles.page}>
            <p className={styles.empty}>That note isn&apos;t here any more.</p>
          </div>
        )}
      </>
    );
  }

  // Once it has a title it's a note, and can't go back to being a quick thought.
  const untitled = title.trim() === "";
  const needsTitle = untitled && !note.inbox;

  const trail = wholeTrail(notes, id);

  function onTitle(value: string) {
    setTitle(value);
    if (value.trim()) edit(id, { title: value });
  }

  function onBody(value: string) {
    const relinked = linkedIds(value).join() !== linkedIds(bodyRef.current).join();
    bodyRef.current = value;
    // The server won't keep a note with nothing in it.
    if (value.trim() || !untitled || !note?.inbox) edit(id, { body: value });
    // Links in the text are listed beside it. Saves first.
    if (relinked) setReloads((n) => n + 1);
  }

  return (
    <>
      <PageHeader title="Notes">
        <span className={styles.status} role="status" data-failed={status === "failed" || undefined}>
          {needsTitle
            ? "Needs a title"
            : { idle: "", saving: "Saving…", saved: "Saved", failed: "Not saved. Trying again…" }[
                status
              ]}
        </span>
        {back}
      </PageHeader>
      <div className={styles.full}>
        <div className={styles.spread}>
          <article className={styles.sheet} aria-label={title || "Quick thought"}>
            <div className={styles.sheetHead}>
              <SubjectPicker
                value={subjectId}
                subjects={subjects}
                onChange={(next) => {
                  setSubjectId(next);
                  edit(id, { subject_id: next });
                  void flush(id);
                }}
              />
              <span className={styles.spacer} />
              <NoteMenu note={note} onChanged={changed} onDelete={onDelete} />
            </div>
            <textarea
              className={`${styles.titleInput} ${styles.sheetTitle}`}
              rows={1}
              maxLength={300}
              value={title}
              onChange={(e) => onTitle(e.target.value.replace(/\n/g, " "))}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                fieldRef.current?.focus();
              }}
              placeholder="The idea, in one sentence"
              aria-label="Title"
            />
            <MarkdownField
              key={text.version}
              ref={fieldRef}
              className={styles.sheetBody}
              defaultValue={text.body}
              autoFocus={text.focus}
              onChange={onBody}
              placeholder="Explain it in your own words. Markdown and LaTeX work: $x^2$. Type [[ to link a note."
              label="Text"
              links={{ noteId: id, subjectId, onOpen, onCreated: reloadSidebar }}
            />
          </article>

          <aside className={styles.side} aria-label="Around this note">
            {note.source && (
              <section className={styles.sideSource}>
                <h3>Made from</h3>
                {note.source.quote && (
                  <blockquote className={styles.quote}>{note.source.quote}</blockquote>
                )}
                <SourceLine source={note.source} />
              </section>
            )}
            {/* A quick thought has to become a note before others can follow it. */}
            {!note.inbox && (
              <section className={styles.group}>
                <h3>Trail</h3>
                {trail.length > 1 ? (
                  <ul className={styles.trail}>
                    {trail.map((r) => (
                      <NoteRow
                        key={r.note.id}
                        id={r.note.id}
                        title={r.note.id === id ? title || r.note.title : r.note.title}
                        depth={r.depth}
                        current={r.note.id === id}
                        onOpen={() => r.note.id !== id && onOpen(r.note.id)}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className={styles.hint}>Notes that follow on from each other, in order.</p>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className={styles.groupAdd}
                  onClick={() => onAddNext(note)}
                >
                  <PlusIcon size={14} />
                  Add the next note
                </Button>
              </section>
            )}
            <LinkedNotes note={note} explain onOpen={onOpen} onChanged={changed} />
          </aside>
        </div>
      </div>
    </>
  );
}
