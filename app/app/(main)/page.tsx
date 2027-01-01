import { listDocuments } from "@/lib/db";
import { listNotes } from "@/lib/notes";
import { Today } from "@/components/today/Today";

// The list comes straight from SQLite, so render per request rather than once at build.
export const dynamic = "force-dynamic";

/** Today: the card drawer. `?subject=<id>` (read on the client) picks the card in front. */
export default function Page() {
  const docs = listDocuments().map(({ id, title, last_page, page_count, subject_id }) => ({
    id,
    title,
    last_page,
    page_count,
    subject_id,
  }));
  return <Today docs={docs} notes={listNotes()} />;
}
