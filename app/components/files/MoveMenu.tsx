"use client";

import { buttonClass } from "@/components/ui/Button";
import { Menu } from "@/components/ui/Menu";
import { FolderIcon } from "@/components/ui/icons";
import type { Subject } from "@/types";

/** Files something (a PDF, a web clip) under another subject, or none. Hidden with no subjects. */
export function MoveMenu({
  title,
  current,
  subjects,
  onMove,
}: {
  title: string;
  current: string | null;
  subjects: Subject[];
  onMove: (subjectId: string | null) => void;
}) {
  if (subjects.length === 0) return null;
  return (
    <Menu.Root>
      <Menu.Trigger
        className={buttonClass({ variant: "ghost", size: "sm", icon: true })}
        aria-label={`Move ${title} to a subject`}
        title="Move to subject"
      >
        <FolderIcon size={14} />
      </Menu.Trigger>
      <Menu.Popup>
        <Menu.RadioGroup
          value={current ?? ""}
          onValueChange={(v: string) => {
            if (v !== (current ?? "")) onMove(v || null);
          }}
        >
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
