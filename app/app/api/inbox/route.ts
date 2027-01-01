import { NextRequest } from "next/server";
import { sourceRef } from "@/app/api/notes/fields";
import { dismiss, listInbox, undismiss } from "@/lib/notes";
import { readJson } from "@/lib/http";

// GET /api/inbox — quick thoughts, PDF notes and web clips waiting to be sorted (InboxItem[]).
export async function GET() {
  return Response.json(listInbox());
}

// POST /api/inbox — { kind: "note" | "clip", id, dismissed }: take a PDF note or clip out of the
// Inbox, or (dismissed: false) put it back. The note or clip itself is never changed.
export async function POST(request: NextRequest) {
  const body = await readJson<{ kind: string; id: string; dismissed: boolean }>(request);
  const ref = sourceRef(body);
  if (ref instanceof Response) return ref;
  if (body?.dismissed === false) undismiss(ref);
  else dismiss(ref);
  return new Response(null, { status: 204 });
}
