"use client";

import { useRef, useState } from "react";
import { sendJson } from "@/components/api";
import { type NoteRequest, useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { ExpandIcon } from "@/components/ui/icons";
import type { Note, Subject } from "@/types";
import MarkdownField, { type MarkdownFieldHandle } from "./editor/MarkdownField";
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
  /** `full`: go on writing it as a full page. */
  onSaved: (note: Note, full: boolean) => void;
}) {
  const { reload } = useShell();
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
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const fieldRef = useRef<MarkdownFieldHandle>(null);

  // Anything can be jotted down without a title, except what belongs to a trail or a source.
  const thought = note ? note.inbox : !parent && !from;
  const ready = title.trim() !== "" || (thought && body.trim() !== "");
  const dirty = title !== initial.title || body !== initial.body || subjectId !== initial.subjectId;

  async function save(full = false) {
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
    if (res?.ok) return onSaved((await res.json()) as Note, full);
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
              ? "Add the next note"
              : from || note
                ? "Turn into a note"
                : "New note"
        }
        className={styles.writer}
        actions={
          <Button
            variant="ghost"
            size="sm"
            icon
            onClick={() => save(true)}
            disabled={!ready || saving}
            aria-label="Save and open as a full page"
            title="Save and open as a full page"
          >
            <ExpandIcon size={15} />
          </Button>
        }
        initialFocus={titleRef}
      >
        <div className={styles.form} onKeyDown={onKeyDown}>
          {parent && <p className={styles.context}>After “{parent.title}”</p>}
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
              if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              fieldRef.current?.focus();
            }}
            placeholder="The idea, in one sentence"
            aria-label="Title"
          />
          <MarkdownField
            ref={fieldRef}
            className={styles.bodyInput}
            defaultValue={initial.body}
            onChange={setBody}
            placeholder="Explain it in your own words. Markdown and LaTeX work: $x^2$. Type [[ to link a note."
            label="Text"
            links={{ noteId: note?.id, subjectId, onCreated: reload }}
          />
          {failed && (
            <p className={styles.error} role="alert">
              That couldn&apos;t be saved. Try again.
            </p>
          )}
          <div className={styles.bar}>
            <SubjectPicker value={subjectId} subjects={subjects} onChange={setSubjectId} />
            <span className={styles.spacer} />
            <Button size="sm" variant="accent" onClick={() => save()} disabled={!ready || saving}>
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
