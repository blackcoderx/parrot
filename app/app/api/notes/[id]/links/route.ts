import { NextRequest } from "next/server";
import { invalidJson, readJson } from "@/lib/http";
import { linkNotes, unlinkNotes } from "@/lib/notes";
import { linkWhy } from "../../fields";

// PUT /api/notes/[id]/links — { to, why? }: link two notes, or change why they're linked.
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/notes/[id]/links">) {
  const { id } = await ctx.params;
  const body = await readJson<{ to: string; why: string }>(request);
  if (!body) return invalidJson();
  const why = linkWhy(body.why);
  if (why instanceof Response) return why;
  if (typeof body.to !== "string" || body.to === id || !linkNotes(id, body.to, why)) {
    return Response.json({ error: "to must be another note" }, { status: 400 });
  }
  return new Response(null, { status: 204 });
}

// DELETE /api/notes/[id]/links?to=<id> — remove the link, whichever end it was made from.
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/notes/[id]/links">) {
  const { id } = await ctx.params;
  unlinkNotes(id, request.nextUrl.searchParams.get("to") ?? "");
  return new Response(null, { status: 204 });
}
