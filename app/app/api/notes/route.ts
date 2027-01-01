import { NextRequest } from "next/server";
import { clipSubject } from "@/app/api/clips/fields";
import { invalidJson, readJson } from "@/lib/http";
import { createNote, listNotes } from "@/lib/notes";
import { noteBody, noteTitle, sourceRef } from "./fields";

// GET /api/notes — every linked note, as summaries (quick thoughts are in /api/inbox).
export async function GET() {
  return Response.json(listNotes());
}

// POST /api/notes — { title?, body?, subjectId?, parentId?, source? } → the new Note. With no
// title it's a quick thought and goes to the Inbox; one that continues a note (parentId) or was
// made from a PDF note or clip (source: { kind, id }) needs a title.
export async function POST(request: NextRequest) {
  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return invalidJson();
  const title = noteTitle(body.title);
  if (title instanceof Response) return title;
  const text = noteBody(body.body);
  if (text instanceof Response) return text;
  const subjectId = clipSubject(body.subjectId);
  if (subjectId instanceof Response) return subjectId;
  const source = body.source == null ? null : sourceRef(body.source);
  if (source instanceof Response) return source;
  const parentId = typeof body.parentId === "string" ? body.parentId : null;

  if (!title && (!text || source || parentId)) {
    return Response.json({ error: "title is required" }, { status: 400 });
  }
  const note = createNote({ title, body: text, subjectId, inbox: !title, parentId, source });
  if (!note) {
    return Response.json({ error: "What this note came from is gone" }, { status: 400 });
  }
  return Response.json(note, { status: 201 });
}
