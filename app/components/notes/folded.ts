import { useSyncExternalStore } from "react";

// Which trails are folded in lists of notes (localStorage, as ids). Shared by every list.

const KEY = "parrot.notes.folded";
const listeners = new Set<() => void>();

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function setFolded(ids: Iterable<string>) {
  try {
    localStorage.setItem(KEY, [...ids].join(","));
  } catch {
    // Private windows may refuse; it just won't fold.
  }
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

export function useFolded(): Set<string> {
  return new Set(useSyncExternalStore(subscribe, read, () => "").split(",").filter(Boolean));
}
