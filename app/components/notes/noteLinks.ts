// Links between notes, as written in their text: a plain Markdown link to the note's page,
// `[its title](/notes?open=<id>)`. Typed as `[[`; used on the server and the client.

/** Maths and code, where a bracket is just a bracket. */
const OPAQUE = /\$[^$]*\$|\\\(.*?\\\)|`[^`]*`/g;
/** From the end of the label on. */
const TARGET = /\]\(\/notes\?open=([\w-]+)\)/g;

const noteHref = (id: string) => `/notes?open=${id}`;

/** What follows the label in every link to a note. */
export const linkTarget = (id: string) => `](${noteHref(id)})`;

/** The note a link goes to, or null if it goes anywhere else. */
export function linkedNote(href: string | undefined): string | null {
  return /^\/notes\?open=([\w-]+)$/.exec(href ?? "")?.[1] ?? null;
}

/** Every note linked from a text. */
export function linkedIds(text: string): string[] {
  return [...new Set([...text.matchAll(TARGET)].map((m) => m[1]))];
}

/** A title as link text: brackets outside maths and code would end the link early. */
export function linkLabel(title: string): string {
  let out = "";
  let at = 0;
  const safe = (s: string) => s.replace(/\[/g, "(").replace(/\]/g, ")");
  for (const m of title.matchAll(OPAQUE)) {
    out += safe(title.slice(at, m.index)) + m[0];
    at = m.index + m[0].length;
  }
  return (out + safe(title.slice(at))).replace(/\\+$/, "");
}

export const noteLink = (id: string, title: string) => `[${linkLabel(title)}${linkTarget(id)}`;

/** Follow a renamed note: links that say its old title say the new one. Reworded ones stay. */
export function relabel(text: string, id: string, from: string, to: string): string {
  return text.replaceAll(noteLink(id, from), () => noteLink(id, to));
}

/** The text with each link to a note replaced, given the note and the link's words. */
export function replaceLinks(text: string, by: (id: string, words: string) => string): string {
  let out = "";
  let at = 0;
  for (const m of text.matchAll(TARGET)) {
    const before = text.slice(at, m.index);
    const start = before.replace(OPAQUE, (s) => " ".repeat(s.length)).lastIndexOf("[");
    out += start < 0 ? before : before.slice(0, start) + by(m[1], before.slice(start + 1));
    at = m.index + m[0].length;
  }
  return out + text.slice(at);
}

/** The text with links to notes as just their words. */
export const plainLinks = (text: string) => replaceLinks(text, (_id, words) => words);
