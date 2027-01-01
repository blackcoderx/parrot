import { listDocuments } from "@/lib/db";
import { FilesPage } from "@/components/files/FilesPage";

// The list comes straight from SQLite, so render per request.
export const dynamic = "force-dynamic";

/** Every PDF, most recently opened first. */
export default function Page() {
  const docs = listDocuments().map(({ id, title, last_page, page_count, subject_id }) => ({
    id,
    title,
    last_page,
    page_count,
    subject_id,
  }));
  return <FilesPage initialDocs={docs} />;
}
