"use client";

import { useState } from "react";
import Link from "next/link";
import Markdown from "@/components/reader/Markdown";
import { matchesFilter } from "@/components/search/filter";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { ChevronIcon } from "@/components/ui/icons";
import type { NoteSummary, Subject } from "@/types";
import { setFolded, useFolded } from "./folded";
import { type OutlineRow, outline } from "./trails";
import styles from "./Notes.module.css";

/** With fewer notes than this there's nothing to hunt for. */
const FILTER_FROM = 6;

/**
 * Linked notes as an outline: each trail's first note, with the notes that continue it indented
 * below. Any note with others under it folds. Typing in the filter lists the matches flat.
 */
export function NoteList({ notes, subjects }: { notes: NoteSummary[]; subjects?: Subject[] }) {
  const [filter, setFilter] = useState("");
  const folded = useFolded();
  const filtering = filter.trim() !== "";

  const all = outline(notes);
  const rows = filtering
    ? notes
        .filter((n) => matchesFilter(`${n.title} ${n.excerpt}`, filter))
        .map((note) => ({ note, depth: 0, count: 1 }))
    : unfolded(all, folded);

  const trails = all.filter((r) => r.depth === 0 && r.count > 1).map((r) => r.note.id);
  const anyOpen = trails.some((id) => !folded.has(id));

  function toggle(id: string) {
    const next = new Set(folded);
    if (!next.delete(id)) next.add(id);
    setFolded(next);
  }

  return (
    <>
      {(notes.length >= FILTER_FROM || trails.length > 1) && (
        <div className={styles.listBar}>
          {notes.length >= FILTER_FROM && (
            <TextInput
              className={styles.filter}
              type="search"
              value={filter}
              onValueChange={setFilter}
              placeholder="Filter notes"
              aria-label="Filter notes"
            />
          )}
          {trails.length > 1 && !filtering && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setFolded(anyOpen ? new Set([...folded, ...trails]) : [])}
            >
              {anyOpen ? "Fold all" : "Unfold all"}
            </Button>
          )}
        </div>
      )}
      {rows.length === 0 && <p className={styles.empty}>Nothing matches.</p>}
      <ul className={styles.list}>
        {rows.map(({ note, depth, count }) => {
          const isFolded = folded.has(note.id);
          return (
            <li
              key={note.id}
              className={styles.row}
              data-depth={depth || undefined}
              style={{ "--depth": Math.min(depth, 6) } as React.CSSProperties}
            >
              {count > 1 && (
                <button
                  className={styles.fold}
                  onClick={() => toggle(note.id)}
                  aria-expanded={!isFolded}
                  aria-label={`Notes after ${note.title}`}
                  title={isFolded ? "Unfold" : "Fold"}
                >
                  <ChevronIcon size={14} />
                </button>
              )}
              <Link href={`/notes?open=${note.id}`} className={styles.rowMain}>
                <span className={styles.rowTitle}>
                  <Markdown inline>{note.title}</Markdown>
                </span>
                <span className={styles.rowMeta}>
                  {[
                    count > 1 && (depth === 0 || isFolded) && `${count} notes`,
                    depth === 0 &&
                      subjects &&
                      (subjects.find((s) => s.id === note.subject_id)?.name ?? "Unsorted"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The rows that aren't inside a folded one. */
function unfolded(rows: OutlineRow[], folded: Set<string>): OutlineRow[] {
  const shown: OutlineRow[] = [];
  for (let i = 0; i < rows.length; i++) {
    shown.push(rows[i]);
    if (folded.has(rows[i].note.id)) i += rows[i].count - 1;
  }
  return shown;
}
