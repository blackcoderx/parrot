"use client";

import { useRef, useState } from "react";
import { sendJson } from "@/components/api";
import Markdown from "@/components/reader/Markdown";
import { ModeToggle } from "@/components/reader/ModeToggle";
import type { NoteRequest } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import type { Note, Subject } from "@/types";
import { SubjectPicker } from "./SubjectPicker";
import styles from "./Notes.module.css";

/**
 * The window for writing a linked note: new, continuing another, made from something in the
 * Inbox, or edited. A new one without a title is a quick thought and is kept in the Inbox.
 */
export default function NoteDialog({
  request,
  subjects,
  onClose,
  onSaved,
}: {
  request: NoteRequest;
  subjects: Subject[];
  onClose: () => void;
  onSaved: (note: Note) => void;
}) {
  const { note, parent, from } = request;
  const initial = {
    title: note?.title ?? "",
    body: note?.body ?? from?.text ?? "",
    subjectId:
      (note ?? parent ?? from)?.subject_id ?? (note ? null : (request.subjectId ?? null)),
  };
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [subjectId, setSubjectId] = useState(initial.subjectId);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  // Anything can be jotted down without a title, except what belongs to a trail or a source.
  const thought = note ? note.inbox : !parent && !from;
  const ready = title.trim() !== "" || (thought && body.trim() !== "");
  const dirty = title !== initial.title || body !== initial.body || subjectId !== initial.subjectId;

  async function save() {
    if (!ready || saving) return;
    setSaving(true);
    setFailed(false);
    const res = await (
      note
        ? sendJson(`/api/notes/${note.id}`, "PATCH", { title, body, subject_id: subjectId })
        : sendJson("/api/notes", "POST", {
            title,
            body,
            subjectId,
            parentId: parent?.id,
            source: from && { kind: from.kind, id: from.id },
          })
    ).catch(() => null);
    if (res?.ok) return onSaved((await res.json()) as Note);
    setSaving(false);
    setFailed(true);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      save();
    }
  }

  return (
    <>
      <Modal
        open
        onOpenChange={(open) => {
          if (open) return;
          if (dirty) setDiscarding(true);
          else onClose();
        }}
        title={
          note && !note.inbox
            ? "Edit note"
            : parent
              ? "Continue the trail"
              : from || note
                ? "Turn into a note"
                : "New note"
        }
        className={styles.writer}
        initialFocus={titleRef}
      >
        <div className={styles.form} onKeyDown={onKeyDown}>
          {parent && <p className={styles.context}>Continues from “{parent.title}”</p>}
          {from?.source && <p className={styles.context}>From {from.source.label}</p>}
          {from?.quote && <blockquote className={styles.quote}>{from.quote}</blockquote>}
          <textarea
            ref={titleRef}
            className={styles.titleInput}
            rows={1}
            maxLength={300}
            value={title}
            onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) e.preventDefault();
            }}
            placeholder="The idea, in one sentence"
            aria-label="Title"
          />
          {preview ? (
            <div className={`${styles.bodyInput} ${styles.prose}`}>
              {body.trim() ? <Markdown>{body}</Markdown> : "Nothing to preview"}
            </div>
          ) : (
            <textarea
              className={styles.bodyInput}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Explain it in your own words. Markdown and LaTeX work: $x^2$"
              aria-label="Text"
            />
          )}
          {failed && (
            <p className={styles.error} role="alert">
              That couldn&apos;t be saved. Try again.
            </p>
          )}
          <div className={styles.bar}>
            <ModeToggle preview={preview} onChange={setPreview} />
            <SubjectPicker value={subjectId} subjects={subjects} onChange={setSubjectId} />
            <span className={styles.spacer} />
            <Button size="sm" variant="accent" onClick={save} disabled={!ready || saving}>
              {title.trim() || !thought ? "Save note" : "Save to Inbox"}
            </Button>
          </div>
        </div>
      </Modal>
      <ConfirmDialog
        open={discarding}
        onOpenChange={setDiscarding}
        title="Discard what you wrote?"
        confirmLabel="Discard"
        onConfirm={onClose}
      >
        It hasn&apos;t been saved.
      </ConfirmDialog>
    </>
  );
}
