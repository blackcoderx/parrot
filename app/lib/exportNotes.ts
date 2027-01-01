import "server-only";

import { strToU8, zipSync, type Zippable } from "fflate";
import { replaceLinks } from "@/components/notes/noteLinks";
import { db } from "./db";
import { allNotes } from "./notes";

// Every linked note and quick thought as Markdown files, one per note in a folder per subject.
// Made to open in Obsidian, where `[[file name]]` links notes, and readable anywhere.

const ROOT = "Parrot notes";
const MAX_NAME = 100;
/** Marked as made on Unix, or some unzip tools garble accented names; then it needs a mode. */
const UNIX_FILE = { os: 3, attrs: 0o100644 << 16 };
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/** A title as a name every system takes for a file, and that can go in a `[[link]]`. */
function fileName(title: string): string {
  const name = title
    .normalize("NFC")
    .replace(/:(?=\s)/g, " -")
    .replace(/[/:|]/g, "-")
    .replace(/[\\*?"<>#^[\]$`{}\p{Cc}]/gu, "")
    .replace(/\s+/g, " ");
  const short = [...name].slice(0, MAX_NAME).join("").replace(/^[. ]+|[. ]+$/g, "");
  return RESERVED.test(short) ? `${short} note` : short || "Note";
}

/** Names that haven't been used yet, ignoring case as Windows and macOS do. */
function uniqueNames(taken: string[] = []) {
  const used = new Set(taken.map((n) => n.toLowerCase()));
  return (wanted: string) => {
    let name = wanted;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${wanted} (${i})`;
    used.add(name.toLowerCase());
    return name;
  };
}

/** `\(…\)` and `\[…\]` as the dollar signs other apps expect; code is left alone. */
function dollarMath(text: string): string {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(/\\\[([\s\S]*?)\\\]/g, (_m, latex) => `$$${latex}$$`)
            .replace(/\\\(([\s\S]*?)\\\)/g, (_m, latex) => `$${latex.trim()}$`),
    )
    .join("");
}

const day = (ms: number) => {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

export function exportNotes(): { name: string; zip: Uint8Array<ArrayBuffer> } {
  const notes = allNotes();
  const subjects = db.prepare("SELECT id, name FROM subjects ORDER BY created_at").all() as {
    id: string;
    name: string;
  }[];
  const links = db
    .prepare("SELECT from_id, to_id, why FROM note_links ORDER BY created_at")
    .all() as { from_id: string; to_id: string; why: string }[];

  const subjectNames = new Map(subjects.map((s) => [s.id, s.name]));
  const folderName = uniqueNames(["Inbox", "Unsorted"]);
  const folders = new Map(subjects.map((s) => [s.id, folderName(fileName(s.name))]));
  // Unique across folders, because a link gives only the name.
  const noteName = uniqueNames();
  const files = new Map(notes.map((n) => [n.id, noteName(fileName(n.name))]));

  const link = (id: string, words: string) => {
    const file = files.get(id);
    if (!file) return words; // it has been deleted
    return words === file || !words ? `[[${file}]]` : `[[${file}|${words}]]`;
  };
  const names = new Map(notes.map((n) => [n.id, n.name]));
  const linkTo = (id: string) => link(id, names.get(id) ?? "");
  const linkedTo = Map.groupBy(
    links.flatMap((l) => [
      { at: l.from_id, to: l.to_id, why: l.why },
      { at: l.to_id, to: l.from_id, why: l.why },
    ]),
    (l) => l.at,
  );
  const children = Map.groupBy(notes, (n) => n.parent_id);

  const out: Zippable = {};
  for (const n of notes) {
    const subject = n.subject_id === null ? undefined : subjectNames.get(n.subject_id);
    const folder = n.inbox
      ? "Inbox"
      : ((n.subject_id !== null && folders.get(n.subject_id)) || "Unsorted");
    const body = dollarMath(n.body)
      .split("\n")
      .map((line) => {
        // In a table, a bare "|" would start a new cell.
        const inTable = /^\s*\|/.test(line);
        return replaceLinks(line, (id, words) => {
          const text = link(id, words);
          return inTable ? text.replace(/\|/g, "\\|") : text;
        });
      })
      .join("\n");

    const properties = [
      `created: ${day(n.created_at)}`,
      `updated: ${day(n.updated_at)}`,
      subject && `subject: ${JSON.stringify(subject)}`,
      n.source && `source: ${JSON.stringify(n.source.label)}`,
    ];
    const trail = [
      n.parent_id !== null && files.has(n.parent_id) && `- Before: ${linkTo(n.parent_id)}`,
      ...(children.get(n.id) ?? []).map((c) => `- After: ${linkTo(c.id)}`),
    ].filter(Boolean);
    const linked = (linkedTo.get(n.id) ?? []).map(
      (l) => `- ${linkTo(l.to)}${l.why && `: ${l.why}`}`,
    );
    const from = n.source && [
      "## Made from",
      n.source.quote && n.source.quote.trim().replace(/^/gm, "> "),
      n.url ? `[${n.source.label.replace(/[[\]]/g, "")}](<${n.url}>)` : n.source.label,
    ];

    const text = [
      `---\n${properties.filter(Boolean).join("\n")}\n---`,
      n.title && `# ${dollarMath(n.title)}`,
      body,
      ...(from ?? []),
      trail.length > 0 && `## Trail\n\n${trail.join("\n")}`,
      linked.length > 0 && `## Linked notes\n\n${linked.join("\n")}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    out[`${ROOT}/${folder}/${files.get(n.id)}.md`] = [
      strToU8(`${text}\n`),
      { mtime: n.updated_at, ...UNIX_FILE },
    ];
  }
  return { name: `${ROOT} ${day(Date.now())}.zip`, zip: zipSync(out) };
}
