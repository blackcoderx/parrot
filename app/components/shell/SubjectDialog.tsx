"use client";

import { useRef, useState } from "react";
import { sendJson } from "@/components/api";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { TextInput } from "@/components/ui/TextInput";
import type { Subject } from "@/types";
import styles from "./SubjectDialog.module.css";

/** Names a new subject, or renames one (`editing.subject`). Closed while `editing` is null. */
export function SubjectDialog({
  editing,
  onClose,
  onSaved,
}: {
  editing: { subject: Subject | null } | null;
  onClose: () => void;
  onSaved: (subject: Subject, added: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  // Keep the last title while the window fades out.
  const [shown, setShown] = useState(editing);
  if (editing && editing !== shown) setShown(editing);

  return (
    <Modal
      open={editing !== null}
      onOpenChange={(open) => !open && onClose()}
      title={shown?.subject ? "Rename subject" : "Add a subject"}
      className={styles.popup}
      initialFocus={inputRef}
    >
      <SubjectForm subject={shown?.subject ?? null} inputRef={inputRef} onSaved={onSaved} />
    </Modal>
  );
}

function SubjectForm({
  subject,
  inputRef,
  onSaved,
}: {
  subject: Subject | null;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onSaved: (subject: Subject, added: boolean) => void;
}) {
  const [name, setName] = useState(subject?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    const res = await (subject
      ? sendJson(`/api/subjects/${subject.id}`, "PATCH", { name: trimmed })
      : sendJson("/api/subjects", "POST", { name: trimmed })
    ).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      setError(
        res?.status === 409
          ? `You already have a subject called “${trimmed}”.`
          : "That couldn't be saved. Try again.",
      );
      return;
    }
    onSaved((await res.json()) as Subject, subject === null);
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <TextInput
        ref={inputRef}
        value={name}
        onFocus={(e) => e.currentTarget.select()}
        onValueChange={(v) => {
          setName(v);
          setError(null);
        }}
        placeholder="Linear Algebra"
        aria-label="Subject name"
        maxLength={80}
      />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="accent"
        size="sm"
        className={styles.save}
        disabled={saving || !name.trim()}
      >
        {subject ? "Save" : "Add subject"}
      </Button>
    </form>
  );
}
