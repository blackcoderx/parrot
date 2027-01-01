"use client";

import { useState } from "react";
import Link from "next/link";
import Markdown from "@/components/reader/Markdown";
import { matchesFilter } from "@/components/search/filter";
import { TextInput } from "@/components/ui/TextInput";
import type { NoteSummary, Subject } from "@/types";
import { outline } from "./trails";
import styles from "./Notes.module.css";

/** With fewer notes than this there's nothing to hunt for. */
const FILTER_FROM = 6;

/**
 * Linked notes as an outline: each trail's first note, with the notes that continue it indented
 * below. Typing in the filter lists the matching notes flat.
 */
export function NoteList({ notes, subjects }: { notes: NoteSummary[]; subjects?: Subject[] }) {
  const [filter, setFilter] = useState("");
  const rows = filter.trim()
    ? notes
        .filter((n) => matchesFilter(`${n.title} ${n.excerpt}`, filter))
        .map((note) => ({ note, depth: 0, count: 1 }))
    : outline(notes);

  return (
    <>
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
      {rows.length === 0 && <p className={styles.empty}>Nothing matches.</p>}
      <ul className={styles.list}>
        {rows.map(({ note, depth, count }) => (
          <li key={note.id}>
            <Link
              href={`/notes?open=${note.id}`}
              className={styles.row}
              data-depth={depth || undefined}
              style={{ "--depth": Math.min(depth, 6) } as React.CSSProperties}
            >
              <span className={styles.rowTitle}>
                <Markdown inline>{note.title}</Markdown>
              </span>
              <span className={styles.rowMeta}>
                {depth === 0 &&
                  [
                    count > 1 && `${count} notes`,
                    subjects &&
                      (subjects.find((s) => s.id === note.subject_id)?.name ?? "Unsorted"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
