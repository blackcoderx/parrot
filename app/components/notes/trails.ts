import type { NoteSummary } from "@/types";

/** A note in an outline of trails. */
export interface OutlineRow {
  note: NoteSummary;
  /** How many notes it's indented under. */
  depth: number;
  /** Notes in the trail from here on, itself included. */
  count: number;
}

/** What continues each note, oldest first, and the notes that continue none in the list. */
function index(notes: NoteSummary[]) {
  const byId = new Map(notes.map((n) => [n.id, n]));
  const after = new Map<string, NoteSummary[]>();
  const starts: NoteSummary[] = [];
  for (const n of notes) {
    if (n.parent_id === null || !byId.has(n.parent_id)) starts.push(n);
    else after.set(n.parent_id, [...(after.get(n.parent_id) ?? []), n]);
  }
  return { byId, next: (id: string) => after.get(id) ?? [], starts };
}

/**
 * The notes as trails: each note that continues no other in the list, followed by everything
 * that continues it. The trail worked on last comes first; within one, oldest first.
 */
export function outline(notes: NoteSummary[]): OutlineRow[] {
  const { next, starts } = index(notes);
  const trails = starts.map((start) => {
    const rows: OutlineRow[] = [];
    const walk = (note: NoteSummary, depth: number) => {
      const row = { note, depth, count: 1 };
      rows.push(row);
      for (const n of next(note.id)) row.count += walk(n, depth + 1);
      return row.count;
    };
    walk(start, 0);
    return { rows, latest: Math.max(...rows.map((r) => r.note.updated_at)) };
  });
  return trails.sort((a, b) => b.latest - a.latest).flatMap((t) => t.rows);
}

/** Just the notes that start a trail, with how many notes each trail has. */
export function trailStarts(notes: NoteSummary[]): OutlineRow[] {
  return outline(notes).filter((r) => r.depth === 0);
}

/**
 * One way through a note's trail, as ids: everything that leads to the note, then what continues
 * it. Where several notes continue one, it follows the first. Just the note if it isn't listed.
 */
export function pathThrough(notes: NoteSummary[], id: string): string[] {
  const { byId, next } = index(notes);
  const path = [id];
  for (let n = byId.get(id); n?.parent_id && byId.has(n.parent_id); n = byId.get(n.parent_id)) {
    path.unshift(n.parent_id);
  }
  for (let n = next(id)[0]; n; n = next(n.id)[0]) path.push(n.id);
  return path;
}

/**
 * The whole trail a note is in, first note first. Notes in a row share a depth, so a long trail
 * still fits a narrow list. Where it splits, each way on is indented, and what follows it is
 * indented once more, to show which way it belongs to.
 */
export function wholeTrail(notes: NoteSummary[], id: string): OutlineRow[] {
  const { byId, next } = index(notes);
  let start = byId.get(id);
  if (!start) return [];
  while (start.parent_id && byId.has(start.parent_id)) start = byId.get(start.parent_id)!;
  const rows: OutlineRow[] = [];
  const walk = (note: NoteSummary, depth: number, startsBranch: boolean): number => {
    const row = { note, depth, count: 1 };
    rows.push(row);
    const on = next(note.id);
    const splits = on.length > 1;
    for (const n of on) row.count += walk(n, splits || startsBranch ? depth + 1 : depth, splits);
    return row.count;
  };
  walk(start, 0, false);
  return rows;
}
