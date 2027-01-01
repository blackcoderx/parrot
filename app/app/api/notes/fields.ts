import "server-only";

import type { SourceRef } from "@/lib/notes";

const MAX_TITLE = 300;
const MAX_BODY = 50_000;
const MAX_WHY = 300;

const bad = (error: string) => Response.json({ error }, { status: 400 });

/** Text of at most `max` characters, trimmed ("" when missing), or an error Response. */
function text(value: unknown, field: string, max: number): string | Response {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return bad(`${field} must be text`);
  if (value.length > max) return bad(`${field} is too long`);
  return value.trim();
}

/** A title is one line. */
export function noteTitle(value: unknown): string | Response {
  const title = text(value, "title", MAX_TITLE);
  return typeof title === "string" ? title.replace(/\s+/g, " ") : title;
}

export const noteBody = (value: unknown) => text(value, "text", MAX_BODY);
export const linkWhy = (value: unknown) => text(value, "why", MAX_WHY);

/** { kind: "note" | "clip", id }, or an error Response. */
export function sourceRef(value: unknown): SourceRef | Response {
  const { kind, id } = (value ?? {}) as Record<string, unknown>;
  if ((kind !== "note" && kind !== "clip") || typeof id !== "string") {
    return bad("expected { kind: note | clip, id }");
  }
  return { kind, id };
}
