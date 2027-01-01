import type { NoteSummary } from "@/types";

/** A note in the outline: how deep in its trail it sits, and the size of the trail it starts. */
export interface OutlineRow {
  note: NoteSummary;
  depth: number;
  /** Notes in the trail, itself included (only meaningful at depth 0). */
  count: number;
}

/**
 * The notes as trails: each note that continues no other in the list, followed by everything
 * that continues it. The trail worked on last comes first; within one, oldest first.
 */
export function outline(notes: NoteSummary[]): OutlineRow[] {
  const ids = new Set(notes.map((n) => n.id));
  const after = new Map<string, NoteSummary[]>();
  const starts: NoteSummary[] = [];
  for (const n of notes) {
    if (n.parent_id === null || !ids.has(n.parent_id)) starts.push(n);
    else after.set(n.parent_id, [...(after.get(n.parent_id) ?? []), n]);
  }
  const trails = starts.map((start) => {
    const rows: OutlineRow[] = [];
    const walk = (note: NoteSummary, depth: number) => {
      rows.push({ note, depth, count: 0 });
      for (const next of after.get(note.id) ?? []) walk(next, depth + 1);
    };
    walk(start, 0);
    rows[0].count = rows.length;
    return { rows, latest: Math.max(...rows.map((r) => r.note.updated_at)) };
  });
  return trails.sort((a, b) => b.latest - a.latest).flatMap((t) => t.rows);
}

/** Just the notes that start a trail, with how many notes each trail has. */
export function trailStarts(notes: NoteSummary[]): OutlineRow[] {
  return outline(notes).filter((r) => r.depth === 0);
}
