import "server-only";

import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { linkedIds, plainLinks } from "@/components/notes/noteLinks";
import { BACKUP_DIR, DB_PATH, ensureDirs } from "./paths";
import { intervals, statusOf, type Srs } from "./srs";
import type {
  CardSource,
  Clip,
  ClipMessage,
  Deadline,
  SearchKind,
  SearchResult,
  DocumentRow,
  Flashcard,
  Grade,
  Highlight,
  Message,
  NormRect,
  SidebarData,
  StudyCard,
  StudyToday,
  Subject,
  SubjectAnnotation,
  SubjectSummary,
} from "@/types";

// Shape as stored in SQLite (rects is a JSON string column).
interface HighlightDbRow extends Omit<Highlight, "rects"> {
  rects: string;
}

// Shape as stored in SQLite (tags and srs are JSON string columns; status, reps and lapses are
// derived from srs).
interface FlashcardDbRow extends Omit<Flashcard, "tags" | "status" | "reps" | "lapses"> {
  tags: string;
  srs: string | null;
}

type StudyCardDbRow = FlashcardDbRow & { document_title: string; subject_id: string | null };

const globalForDb = globalThis as unknown as { parrotDb?: Database.Database };

function createDb(): Database.Database {
  ensureDirs();
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  // Asked before anything is created: an older library is copied before notes are added to it.
  const hasTable = (name: string) =>
    !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
  if (hasTable("documents") && !hasTable("notes")) backUp(db, "before-notes");
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id         TEXT PRIMARY KEY,
      title      TEXT NOT NULL,
      filename   TEXT NOT NULL,
      page_count INTEGER,
      last_page  INTEGER NOT NULL DEFAULT 1,
      added_at   INTEGER NOT NULL,
      opened_at  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS highlights (
      id          TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      page        INTEGER NOT NULL,
      rects       TEXT NOT NULL,
      color       TEXT NOT NULL,
      text        TEXT NOT NULL DEFAULT '',
      note        TEXT,
      created_at  INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_highlights_document ON highlights(document_id);

    -- Saved Ask Parrot threads, each anchored to a highlight.
    CREATE TABLE IF NOT EXISTS chats (
      id           TEXT PRIMARY KEY,
      document_id  TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      highlight_id TEXT REFERENCES highlights(id) ON DELETE SET NULL,
      created_at   INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id         TEXT PRIMARY KEY,
      chat_id    TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      role       TEXT NOT NULL,
      content    TEXT NOT NULL,
      image      TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chats_highlight ON chats(highlight_id);
    CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id);

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Study flashcards, scoped to one document.
    CREATE TABLE IF NOT EXISTS flashcards (
      id          TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      question    TEXT NOT NULL,
      hint        TEXT,
      answer      TEXT NOT NULL,
      page        INTEGER,
      y           REAL,
      section_id  TEXT,
      section     TEXT,
      tags        TEXT NOT NULL DEFAULT '[]',
      created_at  INTEGER NOT NULL,
      updated_at  INTEGER NOT NULL,
      srs         TEXT,    -- FSRS memory state (lib/srs.ts); NULL until first studied
      due         INTEGER  -- srs.due, kept as a column for querying
    );
    CREATE INDEX IF NOT EXISTS idx_flashcards_document ON flashcards(document_id);

    -- Every grade given while studying. state is the card's FSRS state before the grade
    -- (0 = new), so first-time studies can be counted.
    CREATE TABLE IF NOT EXISTS flashcard_reviews (
      id          TEXT PRIMARY KEY,
      card_id     TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
      rating      INTEGER NOT NULL,
      state       INTEGER NOT NULL,
      reviewed_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_flashcard_reviews_card ON flashcard_reviews(card_id);
    CREATE INDEX IF NOT EXISTS idx_flashcard_reviews_time ON flashcard_reviews(reviewed_at);

    -- Resolved PDF outline (table of contents), cached so it's instant on reopen.
    -- Stored PDFs never change, so an entry stays valid until its format version bumps.
    CREATE TABLE IF NOT EXISTS outlines (
      document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
      version     INTEGER NOT NULL,
      data        TEXT NOT NULL
    );

    -- Finished Pomodoro focus sessions. day is the reader's local calendar day
    -- (YYYY-MM-DD, sent by the client) so streaks follow their midnight, not UTC's.
    CREATE TABLE IF NOT EXISTS focus_sessions (
      id          TEXT PRIMARY KEY,
      day         TEXT NOT NULL,
      started_at  INTEGER NOT NULL,
      minutes     INTEGER NOT NULL,
      document_id TEXT REFERENCES documents(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_focus_sessions_day ON focus_sessions(day);

    -- The reader's school subjects; each document sits under at most one.
    CREATE TABLE IF NOT EXISTS subjects (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
      created_at INTEGER NOT NULL
    );

    -- Dates the reader is counting down to (home screen wall calendar). due is their local
    -- calendar day (YYYY-MM-DD), so the count turns over at their midnight, not UTC's.
    CREATE TABLE IF NOT EXISTS deadlines (
      id         TEXT PRIMARY KEY,
      title      TEXT NOT NULL,
      due        TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    -- Passages clipped from web pages by the browser extension (extension/), each with an
    -- optional note and Ask Parrot thread. Separate from highlights/chats, which belong to a PDF.
    CREATE TABLE IF NOT EXISTS clips (
      id         TEXT PRIMARY KEY,
      url        TEXT NOT NULL,
      page_title TEXT NOT NULL,
      quote      TEXT NOT NULL DEFAULT '',
      note       TEXT,
      subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_clips_subject ON clips(subject_id);

    CREATE TABLE IF NOT EXISTS clip_messages (
      id         TEXT PRIMARY KEY,
      clip_id    TEXT NOT NULL REFERENCES clips(id) ON DELETE CASCADE,
      role       TEXT NOT NULL,
      content    TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_clip_messages_clip ON clip_messages(clip_id);
  `);

  // Migrate databases created before a column existed (CREATE TABLE IF NOT EXISTS above is a
  // no-op for them).
  function addColumn(table: string, name: string, ddl: string) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!columns.some((c) => c.name === name)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${ddl}`);
    }
  }
  addColumn("highlights", "note", "TEXT");
  // Deleting a subject leaves its documents Unsorted rather than deleting them.
  addColumn("documents", "subject_id", "TEXT REFERENCES subjects(id) ON DELETE SET NULL");
  db.exec("CREATE INDEX IF NOT EXISTS idx_documents_subject ON documents(subject_id)");
  addColumn("flashcards", "page", "INTEGER");
  addColumn("flashcards", "y", "REAL");
  addColumn("flashcards", "section_id", "TEXT");
  addColumn("flashcards", "section", "TEXT");
  addColumn("flashcards", "tags", "TEXT NOT NULL DEFAULT '[]'");
  addColumn("flashcards", "srs", "TEXT");
  addColumn("flashcards", "due", "INTEGER");
  db.exec("CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards(due)");

  createSearchIndex(db);
  createNoteTables(db);

  // Threads orphaned by highlight deletes before deleteHighlight removed them too. Every
  // saved thread has an anchor, so an anchorless chat can never be reopened.
  db.exec("DELETE FROM chats WHERE highlight_id IS NULL");

  return db;
}

/**
 * Full-text search (FTS5) over everything the reader wrote or marked: PDF notes and highlights
 * (one row per highlight; kind "note" when it has a note) and web clips. Built once from the
 * existing rows, then kept current by triggers, so nothing else has to remember to update it.
 * `title` is only set for clips (their page title); a PDF's own title isn't indexed, or every
 * highlight in "Vector Analysis" would match "vector".
 */
function createSearchIndex(db: Database.Database) {
  const exists = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'search_index'")
    .get();
  if (!exists) {
    db.transaction(() => {
      db.exec(`
        CREATE VIRTUAL TABLE search_index USING fts5(
          kind UNINDEXED, ref_id UNINDEXED, title, quote, note,
          tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3'
        );
        INSERT INTO search_index (kind, ref_id, title, quote, note)
          SELECT CASE WHEN COALESCE(note, '') <> '' THEN 'note' ELSE 'highlight' END,
                 id, '', text, COALESCE(note, '')
            FROM highlights
           WHERE text <> '' OR COALESCE(note, '') <> '';
        INSERT INTO search_index (kind, ref_id, title, quote, note)
          SELECT 'clip', id, page_title, quote, COALESCE(note, '') FROM clips;
      `);
    })();
  }

  // Region highlights with no note (e.g. an AI-pen thread's anchor) have no text to find.
  const highlightRow = (r: string) => `
    INSERT INTO search_index (kind, ref_id, title, quote, note)
    SELECT CASE WHEN COALESCE(${r}.note, '') <> '' THEN 'note' ELSE 'highlight' END,
           ${r}.id, '', ${r}.text, COALESCE(${r}.note, '')
     WHERE ${r}.text <> '' OR COALESCE(${r}.note, '') <> '';`;
  const clipRow = (r: string) => `
    INSERT INTO search_index (kind, ref_id, title, quote, note)
    VALUES ('clip', ${r}.id, ${r}.page_title, ${r}.quote, COALESCE(${r}.note, ''));`;

  db.exec(`
    CREATE TRIGGER IF NOT EXISTS search_highlight_insert AFTER INSERT ON highlights BEGIN
      ${highlightRow("NEW")}
    END;
    CREATE TRIGGER IF NOT EXISTS search_highlight_update AFTER UPDATE OF text, note ON highlights BEGIN
      DELETE FROM search_index WHERE ref_id = OLD.id;
      ${highlightRow("NEW")}
    END;
    CREATE TRIGGER IF NOT EXISTS search_highlight_delete AFTER DELETE ON highlights BEGIN
      DELETE FROM search_index WHERE ref_id = OLD.id;
    END;
    CREATE TRIGGER IF NOT EXISTS search_clip_insert AFTER INSERT ON clips BEGIN
      ${clipRow("NEW")}
    END;
    CREATE TRIGGER IF NOT EXISTS search_clip_update AFTER UPDATE OF page_title, quote, note ON clips BEGIN
      DELETE FROM search_index WHERE ref_id = OLD.id;
      ${clipRow("NEW")}
    END;
    CREATE TRIGGER IF NOT EXISTS search_clip_delete AFTER DELETE ON clips BEGIN
      DELETE FROM search_index WHERE ref_id = OLD.id;
    END;
  `);
}

/**
 * Copy the whole database to ~/.parrot/backups/parrot-<label>.db. Throws if it can't, so an
 * upgrade never starts without its backup.
 */
function backUp(db: Database.Database, label: string) {
  const target = path.join(BACKUP_DIR, `parrot-${label}.db`);
  const partial = `${target}.${process.pid}`;
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    fs.rmSync(partial, { force: true });
    db.prepare("VACUUM INTO ?").run(partial);
    if (!fs.existsSync(target)) fs.renameSync(partial, target);
    // `next build` opens the database from several processes at once: one copy is enough.
    else if (Date.now() - fs.statSync(target).mtimeMs < 60_000) fs.rmSync(partial);
    // Upgraded before, then restored: keep the earlier copy and add this one.
    else fs.renameSync(partial, path.join(BACKUP_DIR, `parrot-${label}-${Date.now()}.db`));
  } catch (err) {
    fs.rmSync(partial, { force: true });
    throw new Error(
      `Parrot couldn't back up your library to ${BACKUP_DIR}, so it hasn't been upgraded. ` +
        "Nothing was changed. Check that there's free disk space, then start Parrot again.",
      { cause: err },
    );
  }
}

/**
 * Linked notes (queries in lib/notes.ts). Everything is in tables of its own, so a Parrot from
 * before notes still opens the library and just doesn't see them.
 */
function createNoteTables(db: Database.Database) {
  db.transaction(() => {
    db.exec(`
      -- One idea each, in the reader's own words. inbox = 1 is a quick thought not yet worked
      -- into a note (its title may be empty). parent_id is the note it continues, making trails.
      -- The source columns say where it came from; source_label outlives the PDF or clip.
      CREATE TABLE IF NOT EXISTS notes (
        id           TEXT PRIMARY KEY,
        title        TEXT NOT NULL DEFAULT '',
        body         TEXT NOT NULL DEFAULT '',
        subject_id   TEXT REFERENCES subjects(id) ON DELETE SET NULL,
        parent_id    TEXT REFERENCES notes(id) ON DELETE SET NULL,
        inbox        INTEGER NOT NULL DEFAULT 0,
        document_id  TEXT REFERENCES documents(id) ON DELETE SET NULL,
        highlight_id TEXT REFERENCES highlights(id) ON DELETE SET NULL,
        page         INTEGER,
        clip_id      TEXT REFERENCES clips(id) ON DELETE SET NULL,
        source_label TEXT,
        created_at   INTEGER NOT NULL,
        updated_at   INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_notes_subject ON notes(subject_id);
      CREATE INDEX IF NOT EXISTS idx_notes_parent ON notes(parent_id);
      CREATE INDEX IF NOT EXISTS idx_notes_document ON notes(document_id);
      CREATE INDEX IF NOT EXISTS idx_notes_highlight ON notes(highlight_id);
      CREATE INDEX IF NOT EXISTS idx_notes_clip ON notes(clip_id);

      -- Two notes that belong together, and why. Shown from both ends; one row per pair.
      CREATE TABLE IF NOT EXISTS note_links (
        from_id    TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
        to_id      TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
        why        TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        PRIMARY KEY (from_id, to_id),
        CHECK (from_id <> to_id)
      );
      CREATE INDEX IF NOT EXISTS idx_note_links_to ON note_links(to_id);

      -- PDF notes (kind 'note', a highlight id) and web clips (kind 'clip') that have been dealt
      -- with: turned into a note, or dismissed. Every other one is in the Inbox.
      CREATE TABLE IF NOT EXISTS inbox_dismissed (
        kind         TEXT NOT NULL,
        ref_id       TEXT NOT NULL,
        dismissed_at INTEGER NOT NULL,
        PRIMARY KEY (kind, ref_id)
      );

      -- Kept apart from search_index, whose kinds an older Parrot expects to know.
      CREATE VIRTUAL TABLE IF NOT EXISTS note_index USING fts5(
        ref_id UNINDEXED, title, body,
        tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3'
      );
      CREATE TRIGGER IF NOT EXISTS note_index_insert AFTER INSERT ON notes BEGIN
        INSERT INTO note_index (ref_id, title, body) VALUES (NEW.id, NEW.title, NEW.body);
      END;
      CREATE TRIGGER IF NOT EXISTS note_index_update AFTER UPDATE OF title, body ON notes BEGIN
        DELETE FROM note_index WHERE ref_id = OLD.id;
        INSERT INTO note_index (ref_id, title, body) VALUES (NEW.id, NEW.title, NEW.body);
      END;
      CREATE TRIGGER IF NOT EXISTS note_index_delete AFTER DELETE ON notes BEGIN
        DELETE FROM note_index WHERE ref_id = OLD.id;
      END;
    `);
  }).immediate();
}

export const db: Database.Database = globalForDb.parrotDb ?? createDb();
if (process.env.NODE_ENV !== "production") globalForDb.parrotDb = db;

// ---------------------------------------------------------------------------
// Document queries
// ---------------------------------------------------------------------------

export function listDocuments(): DocumentRow[] {
  return db
    .prepare("SELECT * FROM documents ORDER BY opened_at DESC")
    .all() as DocumentRow[];
}

export function getDocument(id: string): DocumentRow | undefined {
  return db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as
    | DocumentRow
    | undefined;
}

export function insertDocument(doc: {
  id: string;
  title: string;
  filename: string;
  subject_id: string | null;
}): DocumentRow {
  return db
    .prepare(
      `INSERT INTO documents (id, title, filename, page_count, last_page, added_at, opened_at,
                              subject_id)
       VALUES (@id, @title, @filename, NULL, 1, @now, @now, @subject_id)
       RETURNING *`,
    )
    .get({ ...doc, now: Date.now() }) as DocumentRow;
}

/** Record reading progress (omitted fields keep their value). Returns the row, or undefined if missing. */
export function touchDocument(
  id: string,
  fields: { last_page?: number; page_count?: number },
): DocumentRow | undefined {
  return db
    .prepare(
      `UPDATE documents
          SET last_page  = COALESCE(@last_page, last_page),
              page_count = COALESCE(@page_count, page_count),
              opened_at  = @opened_at
        WHERE id = @id
       RETURNING *`,
    )
    .get({
      id,
      last_page: fields.last_page ?? null,
      page_count: fields.page_count ?? null,
      opened_at: Date.now(),
    }) as DocumentRow | undefined;
}

/** Change a document's title. Leaves opened_at alone so renaming doesn't reorder the library. */
export function renameDocument(id: string, title: string): DocumentRow | undefined {
  return db.prepare("UPDATE documents SET title = ? WHERE id = ? RETURNING *").get(title, id) as
    | DocumentRow
    | undefined;
}

/** File a document under a subject (null = Unsorted). Like a rename, it doesn't reorder the library. */
export function setDocumentSubject(id: string, subjectId: string | null): DocumentRow | undefined {
  return db
    .prepare("UPDATE documents SET subject_id = ? WHERE id = ? RETURNING *")
    .get(subjectId, id) as DocumentRow | undefined;
}

export function deleteDocument(id: string): void {
  db.prepare("DELETE FROM documents WHERE id = ?").run(id);
}

// ---------------------------------------------------------------------------
// Subject queries
// ---------------------------------------------------------------------------

/**
 * Every subject with its file and card counts, cards due by `now`, and when it was last
 * studied (a card reviewed or a file read), least recently studied first (then most due).
 */
export function listSubjects(now = Date.now()): SubjectSummary[] {
  const rows = db
    .prepare(
      `SELECT s.*,
              (SELECT COUNT(*) FROM documents d WHERE d.subject_id = s.id) AS doc_count,
              (SELECT COUNT(*) FROM notes n WHERE n.subject_id = s.id AND n.inbox = 0) AS note_count,
              (SELECT COUNT(*) FROM flashcards f JOIN documents d ON d.id = f.document_id
                WHERE d.subject_id = s.id) AS card_count,
              (SELECT COUNT(*) FROM flashcards f JOIN documents d ON d.id = f.document_id
                WHERE d.subject_id = s.id AND f.due <= @now) AS due,
              (SELECT COUNT(*) FROM flashcards f JOIN documents d ON d.id = f.document_id
                WHERE d.subject_id = s.id AND (f.srs IS NULL OR f.due <= @now)) AS study_count,
              (SELECT d.id FROM documents d WHERE d.subject_id = s.id
                ORDER BY d.opened_at DESC LIMIT 1) AS last_doc_id,
              MAX(COALESCE((SELECT MAX(r.reviewed_at) FROM flashcard_reviews r
                              JOIN flashcards f ON f.id = r.card_id
                              JOIN documents d ON d.id = f.document_id
                             WHERE d.subject_id = s.id), 0),
                  COALESCE((SELECT MAX(d.opened_at) FROM documents d
                             WHERE d.subject_id = s.id), 0)) AS last_studied
         FROM subjects s`,
    )
    .all({ now }) as SubjectSummary[];
  return rows
    .map((r) => ({ ...r, last_studied: r.last_studied || null }))
    .sort(
      (a, b) =>
        (a.last_studied ?? 0) - (b.last_studied ?? 0) ||
        b.due - a.due ||
        a.name.localeCompare(b.name),
    );
}

export function getSubject(id: string): Subject | undefined {
  return db.prepare("SELECT * FROM subjects WHERE id = ?").get(id) as Subject | undefined;
}

/** Whether another subject already has this name (names are unique, ignoring case). */
export function subjectNameTaken(name: string, exceptId?: string): boolean {
  return !!db
    .prepare("SELECT 1 FROM subjects WHERE name = ? AND id IS NOT ?")
    .get(name, exceptId ?? null);
}

export function createSubject(name: string): Subject {
  return db
    .prepare("INSERT INTO subjects (id, name, created_at) VALUES (?, ?, ?) RETURNING *")
    .get(randomUUID(), name, Date.now()) as Subject;
}

export function renameSubject(id: string, name: string): Subject | undefined {
  return db.prepare("UPDATE subjects SET name = ? WHERE id = ? RETURNING *").get(name, id) as
    | Subject
    | undefined;
}

/** Delete a subject; its documents, clips and notes become Unsorted (the FK is ON DELETE SET NULL). */
export function deleteSubject(id: string): void {
  db.prepare("DELETE FROM subjects WHERE id = ?").run(id);
}

export function listSubjectDocuments(subjectId: string): DocumentRow[] {
  return db
    .prepare("SELECT * FROM documents WHERE subject_id = ? ORDER BY opened_at DESC")
    .all(subjectId) as DocumentRow[];
}

/** Every highlight, note and saved thread in the subject's documents, file by file. */
export function listSubjectAnnotations(subjectId: string): SubjectAnnotation[] {
  const rows = db
    .prepare(
      `SELECT h.*, c.id AS chat_id, d.title AS document_title
         FROM highlights h
         JOIN documents d ON d.id = h.document_id
         LEFT JOIN chats c ON c.highlight_id = h.id
        WHERE d.subject_id = ?
        ORDER BY d.opened_at DESC, h.page ASC, h.created_at ASC`,
    )
    .all(subjectId) as (HighlightDbRow & { document_title: string })[];
  return rows.map((row) => ({ ...parseHighlight(row), document_title: row.document_title }));
}

// ---------------------------------------------------------------------------
// Outline cache
// ---------------------------------------------------------------------------

/** The cached outline JSON for a document, or null if absent or from another format version. */
export function getOutline(documentId: string, version: number): string | null {
  const row = db
    .prepare("SELECT data FROM outlines WHERE document_id = ? AND version = ?")
    .get(documentId, version) as { data: string } | undefined;
  return row?.data ?? null;
}

export function saveOutline(documentId: string, version: number, data: string): void {
  db.prepare(
    `INSERT INTO outlines (document_id, version, data) VALUES (?, ?, ?)
     ON CONFLICT(document_id) DO UPDATE SET version = excluded.version, data = excluded.data`,
  ).run(documentId, version, data);
}

// ---------------------------------------------------------------------------
// Flashcard queries
// ---------------------------------------------------------------------------

function toFlashcard(row: FlashcardDbRow): Flashcard {
  const { srs: raw, ...rest } = row;
  const srs = parseSrs(raw);
  return {
    ...rest,
    tags: JSON.parse(row.tags) as string[],
    status: statusOf(srs),
    reps: srs?.reps ?? 0,
    lapses: srs?.lapses ?? 0,
  };
}

function parseSrs(raw: string | null): Srs | null {
  return raw ? (JSON.parse(raw) as Srs) : null;
}

function toStudyCard(row: StudyCardDbRow, now: number): StudyCard {
  const { document_title, subject_id, ...card } = row;
  return {
    ...toFlashcard(card),
    document_title,
    subject_id,
    intervals: intervals(parseSrs(row.srs), now),
  };
}

const STUDY_CARD_SELECT = `SELECT f.*, d.title AS document_title, d.subject_id
                             FROM flashcards f JOIN documents d ON d.id = f.document_id`;

/** Every card from every document, with what each grade would schedule as of `now`. */
export function listStudyCards(now = Date.now()): StudyCard[] {
  const rows = db
    .prepare(`${STUDY_CARD_SELECT} ORDER BY d.opened_at DESC, f.created_at ASC`)
    .all() as StudyCardDbRow[];
  return rows.map((row) => toStudyCard(row, now));
}

/** Cards studied before and due again by `now` (new cards aren't counted). */
export function countDueFlashcards(now = Date.now()): number {
  const row = db.prepare("SELECT COUNT(*) AS n FROM flashcards WHERE due <= ?").get(now) as {
    n: number;
  };
  return row.n;
}

/** SQL tests for what's waiting in the Inbox: a PDF note (`h`) or web clip (`c`) not dealt with. */
export const WAITING = {
  note: `COALESCE(h.note, '') <> '' AND NOT EXISTS
           (SELECT 1 FROM inbox_dismissed x WHERE x.kind = 'note' AND x.ref_id = h.id)`,
  clip: `NOT EXISTS
           (SELECT 1 FROM inbox_dismissed x WHERE x.kind = 'clip' AND x.ref_id = c.id)`,
};

/** The sidebar's subjects, deadlines and counts. */
export function sidebarData(): SidebarData {
  const counts = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM documents) AS files,
              (SELECT COUNT(*) FROM clips) AS clips,
              (SELECT COUNT(*) FROM notes WHERE inbox = 0) AS notes,
              (SELECT COUNT(*) FROM notes WHERE inbox = 1)
                + (SELECT COUNT(*) FROM highlights h WHERE ${WAITING.note})
                + (SELECT COUNT(*) FROM clips c WHERE ${WAITING.clip}) AS inbox`,
    )
    .get() as Pick<SidebarData, "files" | "clips" | "notes" | "inbox">;
  return {
    subjects: listSubjects(),
    deadlines: listDeadlines(),
    due: countDueFlashcards(),
    ...counts,
  };
}

/** A card's memory state: null if never studied, undefined if there's no such card. */
export function getFlashcardSrs(id: string): Srs | null | undefined {
  const row = db.prepare("SELECT srs FROM flashcards WHERE id = ?").get(id) as
    | { srs: string | null }
    | undefined;
  return row && parseSrs(row.srs);
}

/**
 * Store a grade: `next` (from lib/srs.ts `review`) becomes the card's memory state and the
 * grade is logged, in one transaction. `before` is the state it was graded from. Returns the
 * updated card, or undefined if it no longer exists.
 */
export const recordReview = db.transaction(
  (id: string, grade: Grade, before: Srs | null, next: Srs, now: number): StudyCard | undefined => {
    const updated = db
      .prepare("UPDATE flashcards SET srs = ?, due = ? WHERE id = ?")
      .run(JSON.stringify(next), next.due, id);
    if (!updated.changes) return undefined;
    db.prepare(
      `INSERT INTO flashcard_reviews (id, card_id, rating, state, reviewed_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(randomUUID(), id, grade, before?.state ?? 0, now);
    const row = db.prepare(`${STUDY_CARD_SELECT} WHERE f.id = ?`).get(id) as StudyCardDbRow;
    return toStudyCard(row, now);
  },
);

/** Grades given, and new cards studied for the first time, since `since` (epoch ms). */
export function studyCountsSince(since: number): StudyToday {
  return db
    .prepare(
      `SELECT COUNT(*) AS reviewed, COALESCE(SUM(state = 0), 0) AS introduced
         FROM flashcard_reviews WHERE reviewed_at >= ?`,
    )
    .get(since) as StudyToday;
}

export function listFlashcards(documentId: string): Flashcard[] {
  const rows = db
    .prepare("SELECT * FROM flashcards WHERE document_id = ? ORDER BY created_at ASC")
    .all(documentId) as FlashcardDbRow[];
  return rows.map(toFlashcard);
}

export function insertFlashcard(card: {
  id: string;
  document_id: string;
  question: string;
  hint: string | null;
  answer: string;
  source: CardSource | null;
  tags: string[];
}): Flashcard {
  const { source, tags, ...rest } = card;
  const row = db
    .prepare(
      `INSERT INTO flashcards (id, document_id, question, hint, answer, page, y, section_id,
                               section, tags, created_at, updated_at)
       VALUES (@id, @document_id, @question, @hint, @answer, @page, @y, @section_id,
               @section, @tags, @now, @now)
       RETURNING *`,
    )
    .get({
      ...rest,
      page: source?.page ?? null,
      y: source?.y ?? null,
      section_id: source?.section_id ?? null,
      section: source?.section ?? null,
      tags: JSON.stringify(tags),
      now: Date.now(),
    }) as FlashcardDbRow;
  return toFlashcard(row);
}

/**
 * Edit a card (omitted fields keep their value; a null hint clears it). The source is fixed
 * when the card is created.
 */
export function updateFlashcard(
  id: string,
  fields: { question?: string; hint?: string | null; answer?: string; tags?: string[] },
): Flashcard | undefined {
  const row = db
    .prepare(
      `UPDATE flashcards
          SET question   = COALESCE(@question, question),
              hint       = CASE WHEN @setHint THEN @hint ELSE hint END,
              answer     = COALESCE(@answer, answer),
              tags       = COALESCE(@tags, tags),
              updated_at = @now
        WHERE id = @id
       RETURNING *`,
    )
    .get({
      id,
      question: fields.question ?? null,
      setHint: fields.hint !== undefined ? 1 : 0,
      hint: fields.hint ?? null,
      answer: fields.answer ?? null,
      tags: fields.tags ? JSON.stringify(fields.tags) : null,
      now: Date.now(),
    }) as FlashcardDbRow | undefined;
  return row && toFlashcard(row);
}

export function deleteFlashcard(id: string): void {
  db.prepare("DELETE FROM flashcards WHERE id = ?").run(id);
}

// ---------------------------------------------------------------------------
// Highlight queries
// ---------------------------------------------------------------------------

function parseHighlight(row: HighlightDbRow): Highlight {
  return { ...row, rects: JSON.parse(row.rects) as NormRect[] };
}

export function listHighlights(documentId: string): Highlight[] {
  const rows = db
    .prepare(
      `SELECT h.*, c.id AS chat_id
         FROM highlights h
         LEFT JOIN chats c ON c.highlight_id = h.id
        WHERE h.document_id = ?
        ORDER BY h.created_at ASC`,
    )
    .all(documentId) as HighlightDbRow[];
  return rows.map(parseHighlight);
}

export function insertHighlight(h: {
  id: string;
  document_id: string;
  page: number;
  rects: NormRect[];
  color: string;
  text: string;
  note?: string | null;
}): Highlight {
  const created_at = Date.now();
  const note = h.note ?? null;
  db.prepare(
    `INSERT INTO highlights (id, document_id, page, rects, color, text, note, created_at)
     VALUES (@id, @document_id, @page, @rects, @color, @text, @note, @created_at)`,
  ).run({
    ...h,
    rects: JSON.stringify(h.rects),
    note,
    created_at,
  });
  return {
    ...h,
    note,
    created_at,
    chat_id: null,
  };
}

/** Update the note text on a highlight. Returns false if no such highlight. */
export function updateHighlightNote(id: string, note: string): boolean {
  const info = db.prepare("UPDATE highlights SET note = ? WHERE id = ?").run(note, id);
  return info.changes > 0;
}

/** Delete a highlight and any thread anchored to it (messages cascade from the chat). */
export function deleteHighlight(id: string): void {
  db.transaction(() => {
    // chats.highlight_id is ON DELETE SET NULL, which would leave the thread unreachable.
    db.prepare("DELETE FROM chats WHERE highlight_id = ?").run(id);
    db.prepare("DELETE FROM highlights WHERE id = ?").run(id);
  })();
}

// ---------------------------------------------------------------------------
// Chat + message queries (AI harness)
// ---------------------------------------------------------------------------

export function insertChat(chat: {
  id: string;
  document_id: string;
  highlight_id: string | null;
}): void {
  db.prepare(
    `INSERT INTO chats (id, document_id, highlight_id, created_at)
     VALUES (@id, @document_id, @highlight_id, @created_at)`,
  ).run({ ...chat, created_at: Date.now() });
}

export function getChatByHighlight(highlightId: string): { id: string } | undefined {
  return db.prepare("SELECT id FROM chats WHERE highlight_id = ?").get(highlightId) as
    | { id: string }
    | undefined;
}

export function listMessages(chatId: string): Message[] {
  return db
    .prepare("SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC")
    .all(chatId) as Message[];
}

/**
 * Save (upsert) a thread atomically: create its anchor highlight if it doesn't have one
 * yet, create the chat if needed, then replace its messages. All or nothing, so a failure
 * part-way can't leave an orphan highlight behind.
 */
export function saveThread(input: {
  documentId: string;
  highlightId?: string;
  highlight?: { page: number; rects: NormRect[]; color: string; text: string };
  messages: { role: string; content: string; image?: string | null }[];
}): { highlightId: string; chatId: string } {
  return db.transaction(() => {
    let highlightId = input.highlightId;
    if (!highlightId) {
      if (!input.highlight) throw new Error("highlight or highlightId is required");
      highlightId = insertHighlight({
        id: randomUUID(),
        document_id: input.documentId,
        ...input.highlight,
      }).id;
    }

    let chatId = getChatByHighlight(highlightId)?.id;
    if (!chatId) {
      chatId = randomUUID();
      insertChat({ id: chatId, document_id: input.documentId, highlight_id: highlightId });
    }
    replaceMessages(chatId, input.messages);

    return { highlightId, chatId };
  })();
}

/** Replace all messages on a chat (used when saving/updating a thread). */
export function replaceMessages(
  chatId: string,
  msgs: { role: string; content: string; image?: string | null }[],
): void {
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM messages WHERE chat_id = ?").run(chatId);
    const insert = db.prepare(
      `INSERT INTO messages (id, chat_id, role, content, image, created_at)
       VALUES (@id, @chat_id, @role, @content, @image, @created_at)`,
    );
    msgs.forEach((m, i) => {
      insert.run({
        id: randomUUID(),
        chat_id: chatId,
        role: m.role,
        content: m.content,
        image: m.image ?? null,
        created_at: Date.now() + i, // preserve order
      });
    });
  });
  tx();
}

// ---------------------------------------------------------------------------
// Focus (Pomodoro) session queries
// ---------------------------------------------------------------------------

export function insertFocusSession(s: {
  day: string;
  started_at: number;
  minutes: number;
  document_id: string | null;
}): void {
  db.prepare(
    `INSERT INTO focus_sessions (id, day, started_at, minutes, document_id)
     VALUES (@id, @day, @started_at, @minutes, @document_id)`,
  ).run({ id: randomUUID(), ...s });
}

/** Finished focus sessions per local day. */
export function focusDayCounts(): Map<string, number> {
  const rows = db
    .prepare("SELECT day, COUNT(*) AS n FROM focus_sessions GROUP BY day")
    .all() as { day: string; n: number }[];
  return new Map(rows.map((r) => [r.day, r.n]));
}

// ---------------------------------------------------------------------------
// Deadline queries
// ---------------------------------------------------------------------------

/** Every deadline, soonest first (YYYY-MM-DD sorts as text). */
export function listDeadlines(): Deadline[] {
  return db.prepare("SELECT * FROM deadlines ORDER BY due, created_at").all() as Deadline[];
}

export function createDeadline(title: string, due: string): Deadline {
  return db
    .prepare("INSERT INTO deadlines (id, title, due, created_at) VALUES (?, ?, ?, ?) RETURNING *")
    .get(randomUUID(), title, due, Date.now()) as Deadline;
}

export function updateDeadline(id: string, title: string, due: string): Deadline | undefined {
  return db
    .prepare("UPDATE deadlines SET title = ?, due = ? WHERE id = ? RETURNING *")
    .get(title, due, id) as Deadline | undefined;
}

export function deleteDeadline(id: string): void {
  db.prepare("DELETE FROM deadlines WHERE id = ?").run(id);
}

// ---------------------------------------------------------------------------
// Web clip queries
// ---------------------------------------------------------------------------

const CLIP_SELECT = `SELECT c.*, (SELECT COUNT(*) FROM clip_messages m WHERE m.clip_id = c.id)
                       AS message_count
                       FROM clips c`;

/** Clips newest first: every one, one subject's, or the Unsorted ones (`subjectId` null). */
export function listClips(filter: { subjectId?: string | null } = {}): Clip[] {
  if (filter.subjectId === undefined) {
    return db.prepare(`${CLIP_SELECT} ORDER BY c.created_at DESC`).all() as Clip[];
  }
  return db
    .prepare(`${CLIP_SELECT} WHERE c.subject_id IS ? ORDER BY c.created_at DESC`)
    .all(filter.subjectId) as Clip[];
}

export function getClip(id: string): Clip | undefined {
  return db.prepare(`${CLIP_SELECT} WHERE c.id = ?`).get(id) as Clip | undefined;
}

/** Create a clip, and its thread when `messages` is given, in one transaction. */
export function createClip(input: {
  url: string;
  title: string;
  quote: string;
  note: string | null;
  subjectId: string | null;
  messages?: ClipMessage[];
}): Clip {
  const id = randomUUID();
  const now = Date.now();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO clips (id, url, page_title, quote, note, subject_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, input.url, input.title, input.quote, input.note, input.subjectId, now, now);
    if (input.messages) writeClipMessages(id, input.messages);
  })();
  return getClip(id)!;
}

/** Change a clip's note and/or subject (fields left undefined are kept). */
export function updateClip(
  id: string,
  fields: { note?: string | null; subjectId?: string | null },
): Clip | undefined {
  const sets: string[] = ["updated_at = @now"];
  if (fields.note !== undefined) sets.push("note = @note");
  if (fields.subjectId !== undefined) sets.push("subject_id = @subjectId");
  const res = db
    .prepare(`UPDATE clips SET ${sets.join(", ")} WHERE id = @id`)
    .run({ id, now: Date.now(), note: fields.note ?? null, subjectId: fields.subjectId ?? null });
  return res.changes ? getClip(id) : undefined;
}

export function deleteClip(id: string): void {
  db.prepare("DELETE FROM clips WHERE id = ?").run(id);
}

export function listClipMessages(clipId: string): ClipMessage[] {
  return db
    .prepare("SELECT role, content FROM clip_messages WHERE clip_id = ? ORDER BY created_at ASC")
    .all(clipId) as ClipMessage[];
}

/** Replace a clip's saved thread. False when the clip doesn't exist. */
export function replaceClipMessages(clipId: string, messages: ClipMessage[]): boolean {
  return db.transaction(() => {
    const res = db.prepare("UPDATE clips SET updated_at = ? WHERE id = ?").run(Date.now(), clipId);
    if (!res.changes) return false;
    writeClipMessages(clipId, messages);
    return true;
  })();
}

function writeClipMessages(clipId: string, messages: ClipMessage[]): void {
  db.prepare("DELETE FROM clip_messages WHERE clip_id = ?").run(clipId);
  const insert = db.prepare(
    "INSERT INTO clip_messages (id, clip_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)",
  );
  const now = Date.now();
  messages.forEach((m, i) => insert.run(randomUUID(), clipId, m.role, m.content, now + i));
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/**
 * The reader's words as an FTS5 query: each word a quoted prefix ("vect" finds "vector"), all
 * required. Quoting keeps FTS syntax characters (quotes, -, :, *, parentheses) from being read
 * as operators. Null when nothing searchable was typed.
 */
function ftsQuery(text: string): string | null {
  const terms = text
    .split(/\s+/)
    .map((t) => t.replace(/"/g, ""))
    .filter((t) => /[\p{L}\p{N}]/u.test(t));
  return terms.length ? terms.map((t) => `"${t}"*`).join(" ") : null;
}

/** Words for comparing the way the index does: lowercase, accents folded. */
const foldWord = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * A snippet of a note that links to others, leaving out the links' addresses, which are indexed
 * with the rest of its text. Null if the words were only found in those.
 */
function linkedSnippet(title: string, body: string, search: string): string | null {
  const text = plainLinks(body);
  const wanted = (search.match(/[\p{L}\p{N}]+/gu) ?? []).map(foldWord);
  const inTitle = (title.match(/[\p{L}\p{N}]+/gu) ?? []).map(foldWord);
  const found = [...text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].flatMap((m) => {
    const word = foldWord(m[0]);
    const hits = wanted.filter((w) => word.startsWith(w));
    return hits.length ? [{ from: m.index, to: m.index + m[0].length, hits }] : [];
  });
  const all = wanted.every(
    (w) => found.some((f) => f.hits.includes(w)) || inTitle.some((t) => t.startsWith(w)),
  );
  if (!all) return null;
  const from = Math.max(0, (found[0]?.from ?? 0) - 50);
  const to = Math.min(text.length, from + 180);
  let out = from > 0 ? "…" : "";
  let at = from;
  for (const f of found) {
    if (f.to > to) break;
    out += `${text.slice(at, f.from)}\u0001${text.slice(f.from, f.to)}\u0002`;
    at = f.to;
  }
  return out + text.slice(at, to) + (to < text.length ? "…" : "");
}

/** Linked notes matching an FTS5 query, best first; a match in the title counts for more. */
function searchIdeas(text: string, query: string, subject: string | null | undefined, limit: number) {
  const rows = db
    .prepare(
      `SELECT n.id, n.title, n.inbox, n.subject_id, n.body,
              snippet(note_index, -1, char(1), char(2), '…', 24) AS snippet
         FROM note_index i
         JOIN notes n ON n.id = i.ref_id
        WHERE note_index MATCH @query ${subject === undefined ? "" : "AND n.subject_id IS @subject"}
        ORDER BY bm25(note_index, 0, 2.0, 1.0)
        LIMIT @limit`,
    )
    .all({ query, subject: subject ?? null, limit }) as {
    id: string;
    title: string;
    inbox: number;
    subject_id: string | null;
    body: string;
    snippet: string;
  }[];
  return rows.flatMap(({ body, ...r }): SearchResult[] => {
    const snippet = linkedIds(body).length ? linkedSnippet(r.title, body, text) : r.snippet;
    return snippet === null ? [] : [{ kind: "idea", ...r, snippet, inbox: r.inbox === 1 }];
  });
}

/**
 * Notes, highlights and web clips matching `text`, best first, after any linked notes. `subject`
 * narrows to one subject (null = Unsorted); `kind` to one kind ("note" is both sorts of note).
 */
export function search(
  text: string,
  options: { kind?: SearchKind; subject?: string | null; limit?: number } = {},
): SearchResult[] {
  const query = ftsQuery(text);
  if (!query) return [];
  const limit = options.limit ?? 50;
  const ideas =
    options.kind === undefined || options.kind === "note"
      ? searchIdeas(text, query, options.subject, Math.ceil(limit / 2))
      : [];
  const where = ["search_index MATCH @query"];
  if (options.kind) where.push("s.kind = @kind");
  if (options.subject !== undefined) {
    where.push("COALESCE(d.subject_id, c.subject_id) IS @subject");
  }
  const rows = db
    .prepare(
      `SELECT s.kind, s.ref_id AS id,
              -- Matches are wrapped in char(1) … char(2) (components/search/Snippet.tsx).
              snippet(search_index, -1, char(1), char(2), '…', 24) AS snippet,
              COALESCE(d.subject_id, c.subject_id) AS subject_id,
              h.document_id, d.title AS document_title, h.page,
              c.url, c.page_title
         FROM search_index s
         LEFT JOIN highlights h ON s.kind <> 'clip' AND h.id = s.ref_id
         LEFT JOIN documents d ON d.id = h.document_id
         LEFT JOIN clips c ON s.kind = 'clip' AND c.id = s.ref_id
        WHERE ${where.join(" AND ")}
        ORDER BY bm25(search_index, 0, 0, 1.0, 1.0, 1.5)
        LIMIT @limit`,
    )
    .all({
      query,
      kind: options.kind ?? null,
      subject: options.subject ?? null,
      limit: limit - ideas.length,
    }) as (SearchResult & Record<string, unknown>)[];

  // Keep each result to its own kind's fields (the LEFT JOINs fill the others with nulls).
  const rest = rows.map((r): SearchResult =>
    r.kind === "clip"
      ? {
          kind: "clip",
          id: r.id,
          snippet: r.snippet,
          subject_id: r.subject_id,
          url: r.url as string,
          page_title: r.page_title as string,
        }
      : {
          kind: r.kind as "note" | "highlight",
          id: r.id,
          snippet: r.snippet,
          subject_id: r.subject_id,
          document_id: r.document_id as string,
          document_title: r.document_title as string,
          page: r.page as number,
        },
  );
  return [...ideas, ...rest];
}
