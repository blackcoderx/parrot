import { notFound } from "next/navigation";
import {
  listClips,
  listStudyCards,
  listSubjectAnnotations,
  listSubjectDocuments,
  listSubjects,
} from "@/lib/db";
import { listNotes } from "@/lib/notes";
import { SubjectPage, type SubjectTab } from "@/components/subjects/SubjectPage";

// Cards, notes and files come straight from SQLite, so render per request.
export const dynamic = "force-dynamic";

const TABS: SubjectTab[] = ["cards", "ideas", "notes", "clips", "files"];

/**
 * One subject: its flashcards to study, its linked notes, every note and highlight in its PDFs, its web clips, and its files.
 * `?study=1` (Review cards on Today) starts a study session on arrival; `?tab=files` opens a tab.
 */
export default async function Page({ params, searchParams }: PageProps<"/subjects/[id]">) {
  const { id } = await params;
  const { study, tab } = await searchParams;
  const all = listSubjects();
  const subject = all.find((s) => s.id === id);
  if (!subject) notFound();

  const docs = listSubjectDocuments(id).map(({ id, title, last_page, page_count, subject_id }) => ({
    id,
    title,
    last_page,
    page_count,
    subject_id,
  }));

  return (
    <SubjectPage
      key={id}
      subject={subject}
      subjects={all.map(({ id, name, created_at }) => ({ id, name, created_at }))}
      initialDocs={docs}
      ideas={listNotes({ subjectId: id })}
      annotations={listSubjectAnnotations(id)}
      initialClips={listClips({ subjectId: id })}
      initialCards={listStudyCards().filter((c) => c.subject_id === id)}
      autoStudy={study === "1"}
      initialTab={TABS.find((t) => t === tab) ?? "cards"}
    />
  );
}
