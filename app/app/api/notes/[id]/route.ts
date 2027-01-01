import { NextRequest } from "next/server";
import { clipSubject } from "@/app/api/clips/fields";
import { invalidJson, readJson } from "@/lib/http";
import { deleteNote, getNote, updateNote } from "@/lib/notes";
import { noteBody, noteTitle } from "../fields";

const notFound = () => Response.json({ error: "Not found" }, { status: 404 });

// GET /api/notes/[id] — the note with its source, trail and links.
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/notes/[id]">) {
  const { id } = await ctx.params;
  const note = getNote(id);
  return note ? Response.json(note) : notFound();
}

// PATCH /api/notes/[id] — { title?, body?, subject_id?, detach? }. Giving a quick thought a title
// takes it out of the Inbox; `detach: true` starts a trail of its own.
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/notes/[id]">) {
  const { id } = await ctx.params;
  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return invalidJson();
  const note = getNote(id);
  if (!note) return notFound();

  const fields: Parameters<typeof updateNote>[1] = { detach: body.detach === true };
  if ("title" in body) {
    const title = noteTitle(body.title);
    if (title instanceof Response) return title;
    if (!title && !note.inbox) {
      return Response.json({ error: "title is required" }, { status: 400 });
    }
    fields.title = title;
    if (title) fields.inbox = false;
  }
  if ("body" in body) {
    const text = noteBody(body.body);
    if (text instanceof Response) return text;
    fields.body = text;
  }
  if (!(fields.title ?? note.title) && !(fields.body ?? note.body)) {
    return Response.json({ error: "a note can't be empty" }, { status: 400 });
  }
  if ("subject_id" in body) {
    const subjectId = clipSubject(body.subject_id);
    if (subjectId instanceof Response) return subjectId;
    fields.subjectId = subjectId;
  }
  return Response.json(updateNote(id, fields));
}

// DELETE /api/notes/[id] — the note and its links; notes that continued it move up the trail.
export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/notes/[id]">) {
  const { id } = await ctx.params;
  deleteNote(id);
  return new Response(null, { status: 204 });
}
