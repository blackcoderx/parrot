"use client";

import { buttonClass } from "@/components/ui/Button";
import { Menu } from "@/components/ui/Menu";
import { ChevronIcon } from "@/components/ui/icons";
import type { Subject } from "@/types";
import styles from "./Notes.module.css";

/** "Electromagnetism ⌄": which subject a note is for. Hidden with no subjects. */
export function SubjectPicker({
  value,
  subjects,
  onChange,
}: {
  value: string | null;
  subjects: Subject[];
  onChange: (subjectId: string | null) => void;
}) {
  if (subjects.length === 0) return null;
  const name = subjects.find((s) => s.id === value)?.name ?? "Unsorted";
  return (
    <Menu.Root>
      <Menu.Trigger
        className={buttonClass({ variant: "ghost", size: "sm" }, styles.picker)}
        aria-label={`Subject: ${name}`}
      >
        <span>{name}</span>
        <ChevronIcon size={13} />
      </Menu.Trigger>
      <Menu.Popup align="start">
        <Menu.RadioGroup value={value ?? ""} onValueChange={(v: string) => onChange(v || null)}>
          {[...subjects]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((s) => (
              <Menu.RadioItem key={s.id} value={s.id}>
                {s.name}
              </Menu.RadioItem>
            ))}
          <Menu.Separator />
          <Menu.RadioItem value="">Unsorted</Menu.RadioItem>
        </Menu.RadioGroup>
      </Menu.Popup>
    </Menu.Root>
  );
}
