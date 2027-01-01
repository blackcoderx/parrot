// Data shapes shared by the server (lib/db.ts, API routes) and the client components.
// Type-only, so unlike lib/* this module is safe to import from client code.

/** A rectangle in page-normalized coordinates (0..1 of the rendered page box). */
export interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DocumentRow {
  id: string;
  title: string;
  filename: string;
  page_count: number | null;
  last_page: number;
  added_at: number;
  opened_at: number;
  /** The subject it's filed under, or null for Unsorted. */
  subject_id: string | null;
}

/** A school subject the reader files documents under. */
export interface Subject {
  id: string;
  name: string;
  created_at: number;
}

/** A subject with how much is waiting in it and when it was last studied. */
export interface SubjectSummary extends Subject {
  doc_count: number;
  card_count: number;
  /** Cards due for review now. */
  due: number;
  /** Cards a study session could take now: due ones plus never-studied ones. */
  study_count: number;
  /** The subject's most recently read document, or null if it has none. */
  last_doc_id: string | null;
  /** Last card reviewed or file read in this subject (epoch ms), or null if never. */
  last_studied: number | null;
}

/** What the sidebar shows, and every screen around it shares (GET /api/sidebar). */
export interface SidebarData {
  subjects: SubjectSummary[];
  deadlines: Deadline[];
  /** Flashcards due for review now. */
  due: number;
  files: number;
  clips: number;
}

export interface Highlight {
  id: string;
  document_id: string;
  page: number;
  rects: NormRect[];
  color: string;
  text: string;
  /** A reader's note attached to this highlight, or null for plain highlights. */
  note: string | null;
  created_at: number;
  /** Id of an attached saved chat thread, or null. Populated via LEFT JOIN. */
  chat_id: string | null;
}

/** A highlight, note or thread listed on a subject page, which names its document. */
export interface SubjectAnnotation extends Highlight {
  document_title: string;
}

/** Where in the document a flashcard was made, captured when it's created. */
export interface CardSource {
  page: number;
  /** 0 (top) .. 1 (bottom) down the page, e.g. the top of the selection; null = page top. */
  y: number | null;
  /** Id of the enclosing PDF outline entry (a dotted path, e.g. "2.1"), or null. */
  section_id: string | null;
  /** That entry's title, kept so the card can name its section without the outline. */
  section: string | null;
}

export interface Flashcard {
  id: string;
  document_id: string;
  question: string;
  /** Optional nudge shown on request before the answer is revealed. */
  hint: string | null;
  answer: string;
  /** Source fields (see CardSource); all null for cards made without one. */
  page: number | null;
  y: number | null;
  section_id: string | null;
  section: string | null;
  /** The reader's own labels, for filtering. */
  tags: string[];
  created_at: number;
  updated_at: number;
  /** When the scheduler next wants the card (epoch ms), or null for a card never studied. */
  due: number | null;
  /** How well the card is known, derived from its FSRS memory state (see lib/srs.ts). */
  status: CardStatus;
  /** Times studied, and times forgotten after being learned. */
  reps: number;
  lapses: number;
}

/** A card's place on the way to long-term memory; set by the scheduler, not the reader. */
export type CardStatus = "new" | "learning" | "familiar" | "confident" | "mastered";

/** A study grade: 1 Again (forgot), 2 Hard, 3 Good, 4 Easy. */
export type Grade = 1 | 2 | 3 | 4;

/** A card on the study page: from any document, with what each grade would schedule. */
export interface StudyCard extends Flashcard {
  document_title: string;
  /** The document's subject, or null for Unsorted. */
  subject_id: string | null;
  /** Milliseconds until the card is due again after each grade, Again..Easy. */
  intervals: [number, number, number, number];
}

/** Study done since the reader's local midnight. */
export interface StudyToday {
  /** Grades given. */
  reviewed: number;
  /** New cards studied for the first time. */
  introduced: number;
}

export interface Message {
  id: string;
  chat_id: string;
  role: string;
  content: string;
  image: string | null;
  created_at: number;
}

/** Pomodoro lengths, in minutes; a long break replaces every `longEvery`-th short one. */
export interface TimerSettings {
  focusMin: number;
  shortMin: number;
  longMin: number;
  longEvery: number;
}

/** Focus-session streak: consecutive days with a finished session, and today's count. */
export interface FocusStats {
  streak: number;
  today: number;
}

/** A date the reader is counting down to, shown at the foot of the sidebar. */
export interface Deadline {
  id: string;
  title: string;
  /** The reader's local calendar day, YYYY-MM-DD (no time or timezone). */
  due: string;
  created_at: number;
}

/** A passage clipped from a web page by the browser extension, with an optional note. */
export interface Clip {
  id: string;
  url: string;
  page_title: string;
  /** The selected text; may be empty for a note on the whole page. */
  quote: string;
  note: string | null;
  /** Null = Unsorted. */
  subject_id: string | null;
  created_at: number;
  updated_at: number;
  /** Messages in its saved Ask Parrot thread (0 = none). */
  message_count: number;
}

/** One message of a clip's saved Ask Parrot thread. */
export interface ClipMessage {
  role: string;
  content: string;
}

/** What a search result is: a PDF note, a plain highlight, or a web clip. */
export type SearchKind = "note" | "highlight" | "clip";

/**
 * One search hit. `snippet` is the best-matching passage, with each match wrapped in
 * \u0001 … \u0002 (rendered by components/search/Snippet.tsx).
 */
export type SearchResult =
  | {
      kind: "note" | "highlight";
      id: string;
      snippet: string;
      subject_id: string | null;
      document_id: string;
      document_title: string;
      page: number;
    }
  | {
      kind: "clip";
      id: string;
      snippet: string;
      subject_id: string | null;
      url: string;
      page_title: string;
    };
