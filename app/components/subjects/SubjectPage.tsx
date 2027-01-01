"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Tabs } from "@base-ui/react/tabs";
import { ClipList } from "@/components/clips/ClipList";
import { CardDeck } from "@/components/flashcards/CardDeck";
import { FileRow } from "@/components/files/FileRow";
import { useFiles, type FileDoc } from "@/components/files/useFiles";
import { NoteList } from "@/components/notes/NoteList";
import { KindMarker } from "@/components/reader/AnnotationList";
import Markdown from "@/components/reader/Markdown";
import { PageHeader } from "@/components/shell/PageHeader";
import { useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { FileIcon, PlusIcon } from "@/components/ui/icons";
import type {
  Clip,
  NoteSummary,
  StudyCard,
  Subject,
  SubjectAnnotation,
  SubjectSummary,
} from "@/types";
import { matchesFilter } from "@/components/search/filter";
import { formatStudied, isStale } from "./studied";
import studyStyles from "@/components/flashcards/Study.module.css";
import fileStyles from "@/components/files/Files.module.css";
import styles from "./SubjectPage.module.css";

interface Props {
  subject: SubjectSummary;
  /** Every subject, for moving files. */
  subjects: Subject[];
  initialDocs: FileDoc[];
  /** The subject's linked notes. */
  ideas: NoteSummary[];
  /** Notes and highlights in its PDFs. */
  annotations: SubjectAnnotation[];
  /** Web clips filed under this subject (browser extension). */
  initialClips: Clip[];
  initialCards: StudyCard[];
  /** Start a study session straight away (the home screen's Study now, `?study=1`). */
  autoStudy: boolean;
  /** The tab to open on (`?tab=`). */
  initialTab: SubjectTab;
}

export type SubjectTab = "cards" | "ideas" | "notes" | "clips" | "files";

/**
 * A subject's page: study its flashcards, follow its linked notes, review the notes and
 * highlights in its PDFs and its web clips, manage its files.
 */
export function SubjectPage({
  subject,
  subjects,
  initialDocs,
  ideas,
  annotations,
  initialClips,
  initialCards,
  autoStudy,
  initialTab,
}: Props) {
  const { now, addPdf, uploading, reload, writeNote } = useShell();
  const { docs, rename, move, remove } = useFiles(initialDocs, subject.id);
  const [clips, setClips] = useState(initialClips);
  const [studying, setStudying] = useState(false);
  const onStudyingChange = useCallback(
    (on: boolean) => {
      setStudying(on);
      if (!on) reload(); // fewer cards are due now
    },
    [reload],
  );

  // Drop ?study=1 so a refresh or Back doesn't start another session.
  useEffect(() => {
    if (autoStudy) window.history.replaceState(null, "", `/subjects/${subject.id}`);
  }, [autoStudy, subject.id]);

  const stale = isStale(subject.last_studied, now);

  return (
    <>
      <PageHeader
        title={subject.name}
        subtitle={
          !studying && (
            <>
              {plural(docs.length, "file")} · {plural(subject.card_count, "card")} ·{" "}
              <span className={styles.studied} data-stale={stale || undefined}>
                {subject.last_studied === null
                  ? "Not studied yet"
                  : `Last studied ${formatStudied(subject.last_studied, now)}`}
              </span>
            </>
          )
        }
      >
        {!studying && (
          <>
            <Button onClick={() => addPdf(subject.id)} disabled={uploading}>
              <FileIcon />
              {uploading ? "Opening…" : "Add PDF"}
            </Button>
            <Button variant="solid" onClick={() => writeNote({ subjectId: subject.id })}>
              <PlusIcon />
              New note
            </Button>
          </>
        )}
      </PageHeader>
      <div className={studyStyles.page}>
      <Tabs.Root defaultValue={initialTab} className={styles.tabs}>
        {!studying && (
          <Tabs.List className={styles.tabList}>
            <Tabs.Tab value="cards" className={styles.tab}>
              Flashcards
            </Tabs.Tab>
            <Tabs.Tab value="ideas" className={styles.tab}>
              Linked notes
              <span className={styles.tabCount}>{ideas.length}</span>
            </Tabs.Tab>
            <Tabs.Tab value="notes" className={styles.tab}>
              Notes &amp; highlights
              <span className={styles.tabCount}>{annotations.length}</span>
            </Tabs.Tab>
            <Tabs.Tab value="clips" className={styles.tab}>
              Web clips
              <span className={styles.tabCount}>{clips.length}</span>
            </Tabs.Tab>
            <Tabs.Tab value="files" className={styles.tab}>
              Files
              <span className={styles.tabCount}>{docs.length}</span>
            </Tabs.Tab>
            <Tabs.Indicator className={styles.tabIndicator} />
          </Tabs.List>
        )}

        <Tabs.Panel value="cards" className={styles.panel}>
          <CardDeck
            initialCards={initialCards}
            subjectId={subject.id}
            autoStudy={autoStudy}
            onStudyingChange={onStudyingChange}
          />
        </Tabs.Panel>

        <Tabs.Panel value="ideas" className={styles.panel}>
          {ideas.length === 0 ? (
            <p className={studyStyles.muted}>
              No linked notes yet. Write one idea at a time with <strong>New note</strong>.
            </p>
          ) : (
            <NoteList notes={ideas} />
          )}
        </Tabs.Panel>

        <Tabs.Panel value="notes" className={styles.panel}>
          <AnnotationsByFile annotations={annotations} />
        </Tabs.Panel>

        <Tabs.Panel value="clips" className={styles.panel}>
          <ClipList
            clips={clips}
            setClips={setClips}
            subjects={subjects}
            scope={subject.id}
            emptyText="No web clips yet. Save passages from websites with the Parrot browser extension."
          />
        </Tabs.Panel>

        <Tabs.Panel value="files" className={styles.panel}>
          {docs.length === 0 ? (
            <p className={studyStyles.muted}>
              No files yet. Use <strong>Add PDF</strong>, or move one here from Files.
            </p>
          ) : (
            <ul className={fileStyles.list}>
              {docs.map((doc) => (
                <FileRow
                  key={doc.id}
                  doc={doc}
                  onRename={(title) => rename(doc.id, title)}
                  onMove={(subjectId) => move(doc.id, subjectId)}
                  onRemove={() => remove(doc.id)}
                />
              ))}
            </ul>
          )}
        </Tabs.Panel>
      </Tabs.Root>

      </div>
    </>
  );
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/**
 * Every note, highlight and saved thread in the subject, grouped by file (most recently read
 * first) in page order, with a box to filter them by their text. Each opens its file at that
 * spot (and a note opens itself).
 */
function AnnotationsByFile({ annotations }: { annotations: SubjectAnnotation[] }) {
  const [filter, setFilter] = useState("");

  if (annotations.length === 0) {
    return (
      <p className={studyStyles.muted}>
        No notes or highlights yet. Select text while reading to highlight it or add a note.
      </p>
    );
  }

  const files: { id: string; title: string; items: SubjectAnnotation[] }[] = [];
  for (const a of annotations) {
    if (!matchesFilter(`${a.note ?? ""} ${a.text}`, filter)) continue;
    const last = files[files.length - 1];
    if (last?.id === a.document_id) last.items.push(a);
    else files.push({ id: a.document_id, title: a.document_title, items: [a] });
  }

  return (
    <div className={styles.files}>
      <TextInput
        className={styles.filter}
        type="search"
        value={filter}
        onValueChange={setFilter}
        placeholder="Filter notes and highlights"
        aria-label="Filter notes and highlights"
      />
      {files.length === 0 && <p className={studyStyles.muted}>Nothing matches.</p>}
      {files.map((file) => (
        <section key={file.id} className={styles.file}>
          <Link href={`/read/${file.id}`} className={styles.fileTitle}>
            {file.title}
          </Link>
          <ul className={styles.notes}>
            {[...file.items]
              .sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0))
              .map((a) => (
                <li key={a.id}>
                  <Link href={`/read/${a.document_id}?page=${a.page}&note=${a.id}`} className={styles.note}>
                    <KindMarker highlight={a} />
                    <span className={styles.noteBody}>
                      {a.note ? (
                        <>
                          <span className={styles.noteText}>
                            <Markdown inline>{a.note}</Markdown>
                          </span>
                          {a.text && <span className={styles.noteQuote}>{a.text}</span>}
                        </>
                      ) : (
                        <span className={styles.noteText}>
                          {a.text || (a.chat_id ? "Ask Parrot thread on a region" : "Selected region")}
                        </span>
                      )}
                    </span>
                    <span className={styles.notePage}>p. {a.page}</span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
