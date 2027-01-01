"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getJson, sendJson } from "@/components/api";
import { useShell } from "@/components/shell/ShellContext";
import type { DocumentRow } from "@/types";

export type FileDoc = Pick<DocumentRow, "id" | "title" | "last_page" | "page_count" | "subject_id">;

/**
 * A page's list of files, with renaming, moving and removing. Changes show straight away and
 * are undone if they can't be saved. `scope` is the subject the list shows (undefined = every
 * file), so a file moved out of it leaves the list.
 */
export function useFiles(initial: FileDoc[], scope?: string) {
  const router = useRouter();
  const { reload } = useShell();
  const [docs, setDocs] = useState(initial);

  const edit = (id: string, patch: Partial<FileDoc>) =>
    setDocs((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));

  const restore = () =>
    getJson<FileDoc[]>("/api/documents")
      .then((all) => setDocs(scope === undefined ? all : all.filter((d) => d.subject_id === scope)))
      .catch(() => {});

  async function rename(id: string, title: string) {
    edit(id, { title });
    const res = await sendJson(`/api/documents/${id}`, "PATCH", { title }).catch(() => null);
    if (!res?.ok) restore();
  }

  async function move(id: string, subjectId: string | null) {
    if (scope === undefined) edit(id, { subject_id: subjectId });
    else setDocs((prev) => prev.filter((d) => d.id !== id));
    const res = await sendJson(`/api/documents/${id}`, "PATCH", { subject_id: subjectId }).catch(
      () => null,
    );
    if (!res?.ok) restore();
    reload();
    if (scope !== undefined) router.refresh(); // its notes and cards leave the page too
  }

  async function remove(id: string) {
    setDocs((prev) => prev.filter((d) => d.id !== id));
    const res = await fetch(`/api/documents/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) restore();
    reload();
    if (scope !== undefined) router.refresh();
  }

  return { docs, rename, move, remove };
}
