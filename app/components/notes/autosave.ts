import { useSyncExternalStore } from "react";
import { getJson } from "@/components/api";
import type { Note } from "@/types";

// Saving as you write. Edits wait here, outside React, until the server has them: closing a note,
// leaving the page, or the server being down for a moment doesn't lose what was typed.

type Fields = Partial<Pick<Note, "title" | "body" | "subject_id">>;
export type SaveStatus = "idle" | "saving" | "saved" | "failed";

interface Entry {
  /** Edits not on the server yet. */
  fields: Fields;
  status: SaveStatus;
  timer?: ReturnType<typeof setTimeout>;
  running: Promise<void> | null;
}

const WAIT = 600;
const RETRY = 5000;
/** Browsers cap what may still be sent while a page closes at 64 KB. */
const KEEPALIVE_MAX = 20_000;

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

function setStatus(entry: Entry, status: SaveStatus) {
  entry.status = status;
  listeners.forEach((l) => l());
}

const isUnsaved = (entry: Entry) => Object.keys(entry.fields).length > 0;

/** Note an edit; it's sent once the writer pauses. */
export function edit(id: string, fields: Fields) {
  const entry = entries.get(id) ?? { fields: {}, status: "idle" as const, running: null };
  entries.set(id, entry);
  entry.fields = { ...entry.fields, ...fields };
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => flush(id), WAIT);
  setStatus(entry, "saving");
}

/** Send a note's edits now. Resolves once they're saved, or have failed (they're tried again). */
export function flush(id: string): Promise<void> {
  const entry = entries.get(id);
  if (!entry) return Promise.resolve();
  clearTimeout(entry.timer);
  if (!entry.running && !isUnsaved(entry)) return Promise.resolve();
  entry.running ??= send(id, entry).finally(() => {
    entry.running = null;
  });
  return entry.running;
}

async function send(id: string, entry: Entry) {
  // One request at a time, so an older edit can't land on top of a newer one.
  while (isUnsaved(entry)) {
    const fields = entry.fields;
    entry.fields = {};
    const body = JSON.stringify(fields);
    const res = await fetch(`/api/notes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: body.length < KEEPALIVE_MAX,
    }).catch(() => null);
    if (entries.get(id) !== entry) return; // deleted meanwhile
    if (!res?.ok) {
      entry.fields = { ...fields, ...entry.fields };
      clearTimeout(entry.timer);
      entry.timer = setTimeout(() => flush(id), RETRY);
      setStatus(entry, "failed");
      return;
    }
  }
  setStatus(entry, "saved");
}

/** Drop a note's edits, because it's being deleted. */
export function forget(id: string) {
  clearTimeout(entries.get(id)?.timer);
  entries.delete(id);
}

/** Every note's edits sent, so that lists and cards fetched next are up to date. */
export async function flushAll() {
  await Promise.all([...entries.keys()].map(flush));
}

export function hasUnsaved(id: string) {
  const entry = entries.get(id);
  return !!entry && (isUnsaved(entry) || entry.running !== null);
}

/** The note as it stands: the server's copy, with any edits it couldn't take yet. Null if gone. */
export async function latestNote(id: string): Promise<Note | null> {
  await flush(id);
  const note = await getJson<Note>(`/api/notes/${id}`).catch(() => null);
  return note && { ...note, ...entries.get(id)?.fields };
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useSaveStatus(id: string): SaveStatus {
  return useSyncExternalStore(
    subscribe,
    () => entries.get(id)?.status ?? "idle",
    () => "idle",
  );
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => void flushAll());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flushAll();
  });
  window.addEventListener("beforeunload", (e) => {
    // Only when saving isn't working is there something to lose.
    if ([...entries.values()].some((x) => x.status === "failed" && isUnsaved(x))) e.preventDefault();
  });
}
