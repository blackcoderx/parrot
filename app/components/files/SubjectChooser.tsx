"use client";

import { useRef } from "react";
import { Modal } from "@/components/ui/Modal";
import type { Subject } from "@/types";
import { lastSubject } from "./upload";
import styles from "./Files.module.css";

/**
 * Asked after picking a PDF: which subject to file it under. The last one used is focused
 * first. `onChoose(null)` files it as Unsorted.
 */
export function SubjectChooser({
  open,
  subjects,
  onChoose,
  onCancel,
}: {
  open: boolean;
  subjects: Subject[];
  onChoose: (subjectId: string | null) => void;
  onCancel: () => void;
}) {
  const focusRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onCancel()}
      title="Which subject is this for?"
      className={styles.chooser}
      initialFocus={focusRef}
    >
      <ChooserList subjects={subjects} focusRef={focusRef} onChoose={onChoose} />
    </Modal>
  );
}

function ChooserList({
  subjects,
  focusRef,
  onChoose,
}: {
  subjects: Subject[];
  focusRef: React.RefObject<HTMLButtonElement | null>;
  onChoose: (subjectId: string | null) => void;
}) {
  const sorted = [...subjects].sort((a, b) => a.name.localeCompare(b.name));
  const last = lastSubject();
  const focus = last === "" || sorted.some((s) => s.id === last) ? last : sorted[0]?.id;
  const choice = (id: string, name: string) => (
    <li key={id}>
      <button
        ref={id === focus ? focusRef : undefined}
        className={styles.choice}
        data-unsorted={id === "" || undefined}
        onClick={() => onChoose(id || null)}
      >
        {name}
      </button>
    </li>
  );
  return (
    <ul className={styles.choices}>
      {sorted.map((s) => choice(s.id, s.name))}
      {choice("", "Unsorted")}
    </ul>
  );
}
