"use client";

import { createContext, useContext } from "react";
import type { InboxItem, Note, Deadline, SidebarData, Subject } from "@/types";

/** The front card's id when it's the files with no subject. */
export const UNSORTED = "unsorted";

/** What to write: a new note (the default), or `note` to edit one. */
export interface NoteRequest {
  note?: Note;
  /** The note a new one continues. */
  parent?: Pick<Note, "id" | "title" | "subject_id">;
  /** The PDF note or web clip a new one is made from. */
  from?: InboxItem;
  subjectId?: string | null;
  /** Called with the saved note; without it, the note opens on the Notes page. */
  onSaved?: (note: Note) => void;
}

export interface ShellValue extends SidebarData {
  /** The current time, ticking once a minute ("last studied" ages move on their own). */
  now: number;
  /** Fetch the sidebar's subjects and counts again, after changing something they count. */
  reload: () => void;
  setDeadlines: (deadlines: Deadline[]) => void;
  /** The subject at the front of the card drawer on Today (or UNSORTED). */
  front: string;
  /** Pull a subject's card to the front of the drawer, going to Today if needed. */
  showSubject: (id: string) => void;
  /** Pick a PDF and open it. With no subject given, asks which one it's for. */
  addPdf: (subjectId?: string | null) => void;
  uploading: boolean;
  /** Open the window for writing or editing a linked note. */
  writeNote: (request?: NoteRequest) => void;
  addSubject: () => void;
  renameSubject: (subject: Subject) => void;
  openDeadlines: () => void;
  openSettings: () => void;
}

export const ShellContext = createContext<ShellValue | null>(null);

/** What the shell shares with the screens inside it (see Shell). */
export function useShell(): ShellValue {
  const value = useContext(ShellContext);
  if (!value) throw new Error("useShell must be used inside <Shell>");
  return value;
}
