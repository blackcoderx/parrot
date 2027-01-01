"use client";

import { useRef, useState } from "react";
import { sendJson } from "@/components/api";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { TextInput } from "@/components/ui/TextInput";
import type { Note } from "@/types";
import { plainLinks } from "./noteLinks";
import styles from "./Notes.module.css";

/** A flashcard from a note: its idea is the answer, and the reader writes the question. */
export function CardDialog({
  note,
  onClose,
  onSaved,
}: {
  note: Note;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState(() =>
    [note.title, plainLinks(note.body)].filter(Boolean).join("\n\n").slice(0, 5000),
  );
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const ready = question.trim() !== "" && answer.trim() !== "";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    const res = await sendJson("/api/flashcards", "POST", {
      documentId: note.source?.document_id,
      question,
      answer,
      source: { page: note.source?.page },
    }).catch(() => null);
    if (res?.ok) return onSaved();
    setSaving(false);
    setFailed(true);
  }

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Make a flashcard"
      className={styles.linker}
      initialFocus={inputRef}
    >
      <form className={styles.form} onSubmit={save}>
        <TextInput
          ref={inputRef}
          value={question}
          onValueChange={setQuestion}
          maxLength={5000}
          placeholder="A question this note answers"
          aria-label="Question"
        />
        <textarea
          className={styles.answerInput}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          maxLength={5000}
          aria-label="Answer"
        />
        {failed && (
          <p className={styles.error} role="alert">
            That couldn&apos;t be saved. Try again.
          </p>
        )}
        <div className={styles.bar}>
          <span className={styles.context}>Goes with {note.source?.label}</span>
          <span className={styles.spacer} />
          <Button size="sm" variant="accent" type="submit" disabled={!ready || saving}>
            Save card
          </Button>
        </div>
      </form>
    </Modal>
  );
}
