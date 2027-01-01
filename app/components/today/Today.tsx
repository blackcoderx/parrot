"use client";

import Link from "next/link";
import { formatLongDay, localDay } from "@/components/deadlines/dates";
import { progress } from "@/components/files/FileRow";
import type { FileDoc } from "@/components/files/useFiles";
import { trailStarts } from "@/components/notes/trails";
import Markdown from "@/components/reader/Markdown";
import { PageHeader } from "@/components/shell/PageHeader";
import { UNSORTED, useShell } from "@/components/shell/ShellContext";
import { formatStudied } from "@/components/subjects/studied";
import { Button, buttonClass } from "@/components/ui/Button";
import { ArrowIcon, FileIcon, PlusIcon } from "@/components/ui/icons";
import type { NoteSummary, SubjectSummary } from "@/types";
import styles from "./Today.module.css";

/** Rows shown on the front card before "All n files" (or notes). */
const MAX_ROWS = 6;
/** With more cards than this, they sit closer together. */
const ROOMY = 6;

interface Card {
  id: string;
  name: string;
  /** Null for the files and notes that have no subject. */
  subject: SubjectSummary | null;
  files: FileDoc[];
  notes: NoteSummary[];
}

/**
 * The home screen: a drawer of cards, one per subject, each with a tab sticking up. The one that
 * needs studying most starts in front (`front` in Shell); clicking a tab, or a subject in the
 * sidebar, pulls that card forward.
 */
export function Today({ docs, notes }: { docs: FileDoc[]; notes: NoteSummary[] }) {
  const { subjects, now, front, showSubject, addPdf, uploading, writeNote } = useShell();

  // Back to front, so the drawer reads upwards in the sidebar's order.
  const cards: Card[] = [...subjects]
    .sort((a, b) => b.name.localeCompare(a.name))
    .map((s) => ({
      id: s.id,
      name: s.name,
      subject: s,
      files: docs.filter((d) => d.subject_id === s.id),
      notes: notes.filter((n) => n.subject_id === s.id),
    }));
  const noSubject = (x: { subject_id: string | null }) =>
    !subjects.some((s) => s.id === x.subject_id);
  const unsorted = { files: docs.filter(noSubject), notes: notes.filter(noSubject) };
  if (unsorted.files.length + unsorted.notes.length > 0 || cards.length === 0) {
    cards.unshift({ id: UNSORTED, name: "Unsorted", subject: null, ...unsorted });
  }

  const pulled = cards.find((c) => c.id === front) ?? cards[cards.length - 1];
  const behind = cards.filter((c) => c !== pulled);

  return (
    <>
      <PageHeader title={formatLongDay(localDay(now))}>
        <Button onClick={() => addPdf()} disabled={uploading}>
          <FileIcon />
          {uploading ? "Opening…" : "Add PDF"}
        </Button>
        <Button
          variant="solid"
          onClick={() => writeNote({ subjectId: pulled.subject?.id ?? null })}
        >
          <PlusIcon />
          New note
        </Button>
      </PageHeader>

      <section
        className={styles.drawer}
        aria-label="Subjects"
        data-packed={cards.length > ROOMY || undefined}
      >
        {[...behind, pulled].map((card, i) => {
          const on = card === pulled;
          // A card's tab keeps its place (left, middle, right) wherever the card is.
          const slot = cards.indexOf(card) % 3;
          return (
            <div
              key={card.id}
              className={styles.card}
              data-slot={slot}
              data-front={on || undefined}
              style={
                {
                  zIndex: i + 1,
                  // The further back, the darker.
                  "--shade": `${behind.length > 1 ? 11 * (1 - i / (behind.length - 1)) : 5}%`,
                } as React.CSSProperties
              }
            >
              <button
                className={styles.tab}
                aria-expanded={on}
                onClick={() => showSubject(card.id)}
                title={card.name}
              >
                <span className={styles.tabName}>{card.name}</span>
                <span className={styles.tabCount}>{tabCount(card)}</span>
              </button>
              <div className={styles.body} />
            </div>
          );
        })}
        <Front key={pulled.id} card={pulled} z={cards.length + 1} />
      </section>
    </>
  );
}

function tabCount({ subject, files, notes }: Card): string {
  if (subject && subject.due > 0) return `${subject.due} due`;
  if (notes.length > 0) return plural(notes.length, "note");
  return files.length > 0 ? plural(files.length, "file") : "";
}

/**
 * The card in front, opened out: what's waiting, one thing to do next, and its trails of notes
 * (its files, until it has any notes).
 */
function Front({ card, z }: { card: Card; z: number }) {
  const { now, files, subjects, addPdf, addSubject, uploading } = useShell();
  const { subject: s, files: docs, notes } = card;
  const trails = trailStarts(notes);
  const onCard = (look: "main" | "quiet") =>
    buttonClass({}, look === "main" ? styles.mainAction : styles.quietAction);

  if (!s && docs.length + notes.length === 0) {
    return (
      <div className={styles.front} style={{ zIndex: z }}>
        <div className={styles.head}>
          <div className={styles.heading}>
            <h2>Add your first PDF</h2>
            <p>Each subject you study gets a card in this drawer, with its notes and files.</p>
          </div>
          <div className={styles.actions}>
            <Button
              className={styles.mainAction}
              onClick={() => addPdf()}
              disabled={uploading}
            >
              Add PDF
            </Button>
            {subjects.length === 0 && (
              <Button className={styles.quietAction} onClick={addSubject}>
                Add a subject
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const newCards = s ? s.study_count - s.due : 0;
  const meta = s
    ? [
        notes.length > 0 &&
          `${plural(notes.length, "note")} in ${plural(trails.length, "trail")}`,
        plural(s.doc_count, "file"),
        s.card_count > 0 && plural(s.card_count, "card"),
        s.last_studied === null
          ? "Not studied yet"
          : `Last studied ${formatStudied(s.last_studied, now)}`,
      ]
    : [
        `${[
          notes.length > 0 && plural(notes.length, "note"),
          docs.length > 0 && plural(docs.length, "file"),
        ]
          .filter(Boolean)
          .join(" and ")} with no subject yet`,
      ];

  return (
    <div className={styles.front} style={{ zIndex: z }}>
      <div className={styles.head}>
        <div className={styles.heading}>
          <h2>{card.name}</h2>
          <p>{meta.filter(Boolean).join(" · ")}</p>
        </div>
        <div className={styles.actions}>
          {s && s.study_count > 0 ? (
            <Link href={`/subjects/${s.id}?study=1`} className={onCard("main")}>
              {s.due > 0 ? `Review ${plural(s.due, "card")}` : `Study ${plural(newCards, "new card")}`}
            </Link>
          ) : docs.length > 0 ? (
            <Link href={`/read/${docs[0].id}`} className={onCard("main")}>
              Keep reading
            </Link>
          ) : (
            <Button className={styles.mainAction} onClick={() => addPdf(s?.id)} disabled={uploading}>
              Add PDF
            </Button>
          )}
          {s ? (
            <Link href={`/subjects/${s.id}`} className={onCard("quiet")}>
              Open subject
            </Link>
          ) : (
            subjects.length === 0 && (
              <Button className={styles.quietAction} onClick={addSubject}>
                Add a subject
              </Button>
            )
          )}
        </div>
      </div>

      {trails.length > 0 ? (
        <ul className={styles.rows}>
          {trails.slice(0, MAX_ROWS).map(({ note, count }) => (
            <li key={note.id}>
              <Link href={`/notes?open=${note.id}`} className={styles.row}>
                <span className={styles.rowTitle}>
                  <Markdown inline>{note.title}</Markdown>
                </span>
                <span className={styles.rowMeta}>{plural(count, "note")}</span>
                <ArrowIcon />
              </Link>
            </li>
          ))}
          {trails.length > MAX_ROWS && (
            <li>
              <Link href={s ? `/subjects/${s.id}?tab=ideas` : "/notes"} className={styles.row}>
                <span className={styles.rowMeta}>All {trails.length} trails</span>
              </Link>
            </li>
          )}
          {docs.length > 0 && (
            <li>
              <Link href={s ? `/subjects/${s.id}?tab=files` : "/files"} className={styles.row}>
                <span className={styles.rowMeta}>{plural(docs.length, "file")}</span>
              </Link>
            </li>
          )}
        </ul>
      ) : docs.length > 0 ? (
        <ul className={styles.rows}>
          {docs.slice(0, MAX_ROWS).map((d) => (
            <li key={d.id}>
              <Link href={`/read/${d.id}`} className={styles.row}>
                <span className={styles.rowTitle}>{d.title}</span>
                <span className={styles.rowMeta}>{progress(d) || "Not opened yet"}</span>
                <ArrowIcon />
              </Link>
            </li>
          ))}
          {docs.length > MAX_ROWS && (
            <li>
              <Link href={s ? `/subjects/${s.id}?tab=files` : "/files"} className={styles.row}>
                <span className={styles.rowMeta}>
                  {s ? `All ${docs.length} files` : `All ${files} files`}
                </span>
              </Link>
            </li>
          )}
        </ul>
      ) : (
        <p className={styles.blank}>No files here yet.</p>
      )}
    </div>
  );
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
