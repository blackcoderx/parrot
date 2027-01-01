import { NotesPage } from "@/components/notes/NotesPage";
import { pathThrough } from "@/components/notes/trails";
import { getNote, listNotes } from "@/lib/notes";

// Notes come straight from SQLite, so render per request.
export const dynamic = "force-dynamic";

/** Every linked note. `?open=<id>` shows one among its trail; see NotesPage for the rest. */
export default async function Page({ searchParams }: PageProps<"/notes">) {
  const { open, beside } = await searchParams;
  const notes = listNotes();
  const ids = typeof open === "string" ? pathThrough(notes, open) : [];
  if (typeof beside === "string") ids.push(beside);
  return <NotesPage initialNotes={notes} initialOpen={ids.flatMap((id) => getNote(id) ?? [])} />;
}
