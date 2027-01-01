"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { PageHeader } from "@/components/shell/PageHeader";
import { useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import type { Note } from "@/types";
import { edit, flush, hasUnsaved, latestNote, useSaveStatus } from "./autosave";
import type { MarkdownFieldHandle } from "./editor/MarkdownField";
import { NoteAround, SourceLine } from "./NoteAround";
import { NoteMenu } from "./NoteMenu";
import { SubjectPicker } from "./SubjectPicker";
import styles from "./Notes.module.css";

const MarkdownField = dynamic(() => import("./editor/MarkdownField"), { ssr: false });

/**
 * A note as a full page, to read and to write: what you type is formatted as you go and saves by
 * itself. What it was made from and the notes around it stay beside it. Give it `key={id}`.
 */
export function FullNote({
  id,
  onOpen,
  onBack,
  onDelete,
}: {
  id: string;
  /** Follow a link to another note. */
  onOpen: (id: string) => void;
  /** Back to the cards. */
  onBack: () => void;
  onDelete: () => void;
}) {
  const { subjects } = useShell();
  // Always fetched afresh, never from a cached page: saving over newer text would lose it.
  const [note, setNote] = useState<Note | null | undefined>();
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState<string | null>(null);
  // The editor keeps its own text, so loading another copy means a new editor.
  const [text, setText] = useState({ version: 0, body: "" });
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
      setText((prev) => ({ version: prev.version + 1, body: fresh.body }));
    }
  });

  // `reloads` asks for it again, after its links change or the window is returned to (it may have
  // been edited in another one).
  const [reloads, setReloads] = useState(0);
  const reload = () => setReloads((n) => n + 1);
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

  function onTitle(value: string) {
    setTitle(value);
    if (value.trim()) edit(id, { title: value });
  }

  function onBody(value: string) {
    bodyRef.current = value;
    // The server won't keep a note with nothing in it.
    if (value.trim() || !untitled || !note?.inbox) edit(id, { body: value });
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
              <NoteMenu note={note} onChanged={reload} onDelete={onDelete} />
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
              onChange={onBody}
              placeholder="Explain it in your own words. Markdown and LaTeX work: $x^2$"
              label="Text"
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
            <NoteAround note={note} onOpen={onOpen} onChanged={reload} />
          </aside>
        </div>
      </div>
    </>
  );
}
