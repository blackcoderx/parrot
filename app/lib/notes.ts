import "server-only";

import { randomUUID } from "node:crypto";
import { WAITING, db } from "./db";
import { linkTarget, linkedIds, plainLinks, relabel } from "@/components/notes/noteLinks";
import type { InboxItem, Note, NoteRef, NoteSource, NoteSummary } from "@/types";

// Linked notes and the Inbox. Tables: createNoteTables in lib/db.ts.

/** A quick thought has no title, so it goes by its first line. */
const TITLE = (n: string) =>
  `CASE WHEN ${n}.title <> '' THEN ${n}.title
        ELSE substr(${n}.body, 1, CASE WHEN instr(${n}.body, char(10)) > 1
                                       THEN instr(${n}.body, char(10)) - 1 ELSE 120 END) END`;

/** Every linked note (not quick thoughts), oldest first. */
export function listNotes(filter: { subjectId?: string } = {}): NoteSummary[] {
  const notes = db
    .prepare(
      `SELECT id, title, substr(body, 1, 600) AS excerpt, subject_id, parent_id, created_at,
              updated_at
         FROM notes
        WHERE inbox = 0 ${filter.subjectId === undefined ? "" : "AND subject_id = @subjectId"}
        ORDER BY created_at ASC`,
    )
    .all({ subjectId: filter.subjectId ?? null }) as NoteSummary[];
  return notes.map((n) => ({ ...n, excerpt: plainLinks(n.excerpt).slice(0, 200) }));
}

interface NoteDbRow {
  id: string;
  title: string;
  body: string;
  subject_id: string | null;
  parent_id: string | null;
  inbox: number;
  document_id: string | null;
  highlight_id: string | null;
  page: number | null;
  clip_id: string | null;
  source_label: string | null;
  created_at: number;
  updated_at: number;
  document_title: string | null;
  quote: string | null;
}

function sourceOf(n: NoteDbRow): NoteSource | null {
  if (n.source_label === null) return null;
  const quote = n.quote ?? "";
  if (n.page === null) {
    return {
      kind: "clip",
      label: n.source_label,
      href: n.clip_id && `/clips?clip=${n.clip_id}`,
      quote,
      document_id: null,
      page: null,
    };
  }
  return {
    kind: "pdf",
    // The PDF may have been renamed since.
    label: n.document_title === null ? n.source_label : pdfLabel(n.document_title, n.page),
    href: n.document_id && readHref(n.document_id, n.page, n.highlight_id),
    quote,
    document_id: n.document_id,
    page: n.document_id === null ? null : n.page,
  };
}

const pdfLabel = (title: string, page: number) => `${title}, p. ${page}`;
const readHref = (documentId: string, page: number, highlightId: string | null) =>
  `/read/${documentId}?page=${page}${highlightId ? `&note=${highlightId}` : ""}`;

const ROWS = `SELECT n.*, d.title AS document_title, COALESCE(h.text, c.quote) AS quote, c.url,
                     ${TITLE("n")} AS name
                FROM notes n
                LEFT JOIN documents d ON d.id = n.document_id
                LEFT JOIN highlights h ON h.id = n.highlight_id
                LEFT JOIN clips c ON c.id = n.clip_id`;

/** Every note and quick thought with its text and source, oldest first, to export. */
export function allNotes() {
  const rows = db.prepare(`${ROWS} ORDER BY n.created_at ASC`).all() as (NoteDbRow & {
    name: string;
    /** The page a web clip came from. */
    url: string | null;
  })[];
  return rows.map((n) => ({ ...n, name: plainLinks(n.name), source: sourceOf(n) }));
}

export function getNote(id: string): Note | undefined {
  const row = db.prepare(`${ROWS} WHERE n.id = ?`).get(id) as NoteDbRow | undefined;
  if (!row) return undefined;

  const ref = `SELECT n.id, ${TITLE("n")} AS title, n.subject_id`;
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    subject_id: row.subject_id,
    inbox: row.inbox === 1,
    source: sourceOf(row),
    parent: (db.prepare(`${ref} FROM notes n WHERE n.id = ?`).get(row.parent_id) ??
      null) as NoteRef | null,
    children: db
      .prepare(`${ref} FROM notes n WHERE n.parent_id = ? ORDER BY n.created_at ASC`)
      .all(id) as NoteRef[],
    links: linksOf(row, ref),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * The notes linked to this one: those in note_links, then those one of the two links to in its
 * text. The text is read each time rather than copied into note_links, so they can't disagree.
 */
function linksOf({ id, body }: NoteDbRow, ref: string): Note["links"] {
  const made = db
    .prepare(
      `${ref}, l.why
         FROM note_links l
         JOIN notes n ON n.id = CASE WHEN l.from_id = @id THEN l.to_id ELSE l.from_id END
        WHERE l.from_id = @id OR l.to_id = @id
        ORDER BY l.created_at ASC`,
    )
    .all({ id }) as (NoteRef & { why: string })[];
  const inText = db
    .prepare(
      `${ref} FROM notes n
        WHERE n.id <> @id
          AND (n.id IN (SELECT value FROM json_each(@ids)) OR instr(n.body, @target) > 0)
        ORDER BY n.created_at ASC`,
    )
    .all({ id, ids: JSON.stringify(linkedIds(body)), target: linkTarget(id) }) as NoteRef[];
  const inTextIds = new Set(inText.map((n) => n.id));
  const madeIds = new Set(made.map((n) => n.id));
  return [
    ...made.map((n) => ({ ...n, in_text: inTextIds.has(n.id) })),
    ...inText.filter((n) => !madeIds.has(n.id)).map((n) => ({ ...n, why: "", in_text: true })),
  ];
}

/** What a note can be made from: a PDF note (its highlight id) or a web clip. */
export interface SourceRef {
  kind: "note" | "clip";
  id: string;
}

/** The source columns for a note made from `source`, or undefined if that's gone. */
function sourceColumns(source: SourceRef) {
  const none = { document_id: null, highlight_id: null, page: null, clip_id: null };
  if (source.kind === "clip") {
    const clip = db.prepare("SELECT page_title FROM clips WHERE id = ?").get(source.id) as
      | { page_title: string }
      | undefined;
    return clip && { ...none, clip_id: source.id, source_label: clip.page_title };
  }
  const h = db
    .prepare(
      `SELECT h.document_id, h.page, d.title
         FROM highlights h JOIN documents d ON d.id = h.document_id
        WHERE h.id = ?`,
    )
    .get(source.id) as { document_id: string; page: number; title: string } | undefined;
  return (
    h && {
      ...none,
      document_id: h.document_id,
      highlight_id: source.id,
      page: h.page,
      source_label: pdfLabel(h.title, h.page),
    }
  );
}

/**
 * Write a note. `parentId` is the note it continues; `source` is the PDF note or clip it was made
 * from, which leaves the Inbox. Returns null if either no longer exists.
 */
export function createNote(input: {
  title: string;
  body: string;
  subjectId: string | null;
  inbox: boolean;
  parentId: string | null;
  source: SourceRef | null;
}): Note | null {
  const id = randomUUID();
  return db.transaction(() => {
    if (
      input.parentId !== null &&
      !db.prepare("SELECT 1 FROM notes WHERE id = ? AND inbox = 0").get(input.parentId)
    ) {
      return null;
    }
    const source = input.source
      ? sourceColumns(input.source)
      : { document_id: null, highlight_id: null, page: null, clip_id: null, source_label: null };
    if (!source) return null;
    db.prepare(
      `INSERT INTO notes (id, title, body, subject_id, parent_id, inbox, document_id, highlight_id,
                          page, clip_id, source_label, created_at, updated_at)
       VALUES (@id, @title, @body, @subjectId, @parentId, @inbox, @document_id, @highlight_id,
               @page, @clip_id, @source_label, @now, @now)`,
    ).run({
      id,
      title: input.title,
      body: input.body,
      subjectId: input.subjectId,
      parentId: input.parentId,
      inbox: input.inbox ? 1 : 0,
      ...source,
      now: Date.now(),
    });
    if (input.source) dismiss(input.source);
    return getNote(id)!;
  })();
}

/**
 * Change a note (fields left out are kept). `detach` starts a trail of its own. A parent can't be
 * set here, only when the note is made, so trails can never loop. A new title is carried into the
 * notes that link to it.
 */
export function updateNote(
  id: string,
  fields: {
    title?: string;
    body?: string;
    subjectId?: string | null;
    inbox?: boolean;
    detach?: boolean;
  },
): Note | undefined {
  const sets = ["updated_at = @now"];
  if (fields.title !== undefined) sets.push("title = @title");
  if (fields.body !== undefined) sets.push("body = @body");
  if (fields.subjectId !== undefined) sets.push("subject_id = @subjectId");
  if (fields.inbox !== undefined) sets.push("inbox = @inbox");
  if (fields.detach) sets.push("parent_id = NULL");
  return db.transaction(() => {
    if (fields.title) rename(id, fields.title);
    db.prepare(`UPDATE notes SET ${sets.join(", ")} WHERE id = @id`).run({
      id,
      now: Date.now(),
      title: fields.title ?? null,
      body: fields.body ?? null,
      subjectId: fields.subjectId ?? null,
      inbox: fields.inbox ? 1 : 0,
    });
    return getNote(id);
  })();
}

/** Put a note's new title in the links to it. Those notes don't count as worked on. */
function rename(id: string, title: string): void {
  const old = db.prepare("SELECT title FROM notes WHERE id = ?").get(id) as
    | { title: string }
    | undefined;
  if (!old?.title || old.title === title) return;
  const linking = db
    .prepare("SELECT id, body FROM notes WHERE id <> ? AND instr(body, ?) > 0")
    .all(id, linkTarget(id)) as { id: string; body: string }[];
  const update = db.prepare("UPDATE notes SET body = ? WHERE id = ?");
  for (const n of linking) {
    const body = relabel(n.body, id, old.title, title);
    if (body !== n.body) update.run(body, n.id);
  }
}

/** Delete a note and its links. Notes that continued it now continue the one before it. */
export function deleteNote(id: string): void {
  db.transaction(() => {
    db.prepare(
      `UPDATE notes SET parent_id = (SELECT parent_id FROM notes WHERE id = @id)
        WHERE parent_id = @id`,
    ).run({ id });
    db.prepare("DELETE FROM notes WHERE id = ?").run(id);
  })();
}

/** Link two notes, or change why they're linked. False if either doesn't exist. */
export function linkNotes(a: string, b: string, why: string): boolean {
  return db.transaction(() => {
    const found = db.prepare("SELECT COUNT(*) AS n FROM notes WHERE id IN (?, ?)").get(a, b) as {
      n: number;
    };
    if (found.n !== 2) return false;
    const changed = db
      .prepare(
        `UPDATE note_links SET why = @why
          WHERE (from_id = @a AND to_id = @b) OR (from_id = @b AND to_id = @a)`,
      )
      .run({ a, b, why });
    if (!changed.changes) {
      db.prepare(
        "INSERT INTO note_links (from_id, to_id, why, created_at) VALUES (?, ?, ?, ?)",
      ).run(a, b, why, Date.now());
    }
    return true;
  })();
}

export function unlinkNotes(a: string, b: string): void {
  db.prepare(
    `DELETE FROM note_links
      WHERE (from_id = @a AND to_id = @b) OR (from_id = @b AND to_id = @a)`,
  ).run({ a, b });
}

// ---------------------------------------------------------------------------
// Inbox
// ---------------------------------------------------------------------------

/** Quick thoughts, and the PDF notes and web clips not dealt with yet, newest first. */
export function listInbox(): InboxItem[] {
  const thoughts = db
    .prepare(
      `SELECT id, CASE WHEN title = '' THEN body ELSE title || char(10) || char(10) || body END
                AS text, subject_id, created_at
         FROM notes WHERE inbox = 1`,
    )
    .all() as Pick<InboxItem, "id" | "text" | "subject_id" | "created_at">[];
  const notes = db
    .prepare(
      `SELECT h.id, h.note AS text, h.text AS quote, h.document_id, h.page, h.created_at,
              d.title, d.subject_id
         FROM highlights h JOIN documents d ON d.id = h.document_id
        WHERE ${WAITING.note}`,
    )
    .all() as (Omit<InboxItem, "kind" | "source"> & {
    document_id: string;
    page: number;
    title: string;
  })[];
  const clips = db
    .prepare(
      `SELECT c.id, COALESCE(c.note, '') AS text, c.quote, c.page_title, c.subject_id, c.created_at
         FROM clips c WHERE ${WAITING.clip}`,
    )
    .all() as (Omit<InboxItem, "kind" | "source"> & { page_title: string })[];

  return [
    ...thoughts.map((t): InboxItem => ({ kind: "thought", ...t, quote: "", source: null })),
    ...notes.map(
      ({ document_id, page, title, ...n }): InboxItem => ({
        kind: "note",
        ...n,
        source: { label: pdfLabel(title, page), href: readHref(document_id, page, n.id) },
      }),
    ),
    ...clips.map(
      ({ page_title, ...c }): InboxItem => ({
        kind: "clip",
        ...c,
        source: { label: page_title, href: `/clips?clip=${c.id}` },
      }),
    ),
  ].sort((a, b) => b.created_at - a.created_at);
}

/** Take a PDF note or clip out of the Inbox. The note or clip itself isn't touched. */
export function dismiss({ kind, id }: SourceRef): void {
  db.prepare(
    "INSERT OR IGNORE INTO inbox_dismissed (kind, ref_id, dismissed_at) VALUES (?, ?, ?)",
  ).run(kind, id, Date.now());
}

export function undismiss({ kind, id }: SourceRef): void {
  db.prepare("DELETE FROM inbox_dismissed WHERE kind = ? AND ref_id = ?").run(kind, id);
}
