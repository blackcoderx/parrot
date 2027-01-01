import { NotesPage } from "@/components/notes/NotesPage";
import { openIds } from "@/components/notes/open";
import { getNote, listNotes } from "@/lib/notes";

// Notes come straight from SQLite, so render per request.
export const dynamic = "force-dynamic";

/** Every linked note. `?open=<id>,<id>` opens those side by side. */
export default async function Page({ searchParams }: PageProps<"/notes">) {
  const { open } = await searchParams;
  const ids = openIds(typeof open === "string" ? open : null);
  return (
    <NotesPage initialNotes={listNotes()} initialOpen={ids.flatMap((id) => getNote(id) ?? [])} />
  );
}
