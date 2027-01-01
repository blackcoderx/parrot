"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { getJson } from "@/components/api";
import { DeadlinesDialog } from "@/components/deadlines/DeadlinesDialog";
import { SubjectChooser } from "@/components/files/SubjectChooser";
import { uploadPdf } from "@/components/files/upload";
import { NotePeek } from "@/components/notes/NotePeek";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { pickStudyNext } from "@/components/subjects/studied";
import { useNow } from "@/components/timer/TimerProvider";
import type { Deadline, SidebarData, Subject } from "@/types";
import { ShellContext, UNSORTED, type NoteRequest, type ShellValue } from "./ShellContext";
import { Sidebar } from "./Sidebar";
import { SubjectDialog } from "./SubjectDialog";
import styles from "./Shell.module.css";

// Markdown and maths rendering come with it, so it loads when first opened.
const NoteDialog = dynamic(() => import("@/components/notes/NoteDialog"), { ssr: false });

/**
 * The frame around every screen but the PDF reader: the sidebar, the page, and the windows that
 * open from anywhere (deadlines, settings, adding a PDF or a subject). Layouts aren't rendered
 * again as you move between pages, so the shell keeps its own copy of the sidebar's data and
 * fetches it again on each navigation.
 */
export function Shell({ initial, children }: { initial: SidebarData; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const asked = useSearchParams().get("subject");
  const now = useNow(true, 60_000);

  const [data, setData] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    // router.refresh() brought fresh props.
    setSeen(initial);
    setData(initial);
  }
  const reload = useCallback(() => {
    getJson<SidebarData>("/api/sidebar")
      .then(setData)
      .catch(() => {});
  }, []);
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    reload();
  }, [pathname, reload]);

  // ---- Adding a PDF ----
  const inputRef = useRef<HTMLInputElement>(null);
  const target = useRef<string | null | undefined>(undefined);
  const [pending, setPending] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);

  async function upload(file: File, subjectId: string | null) {
    setPending(null);
    setUploadFailed(false);
    setUploading(true);
    try {
      router.push(`/read/${await uploadPdf(file, subjectId)}`);
    } catch {
      setUploading(false);
      setUploadFailed(true);
    }
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (!file) return;
    if (target.current !== undefined) upload(file, target.current);
    else if (data.subjects.length === 0) upload(file, null);
    else setPending(file);
  }

  // ---- Windows ----
  const [deadlinesOpen, setDeadlinesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [writing, setWriting] = useState<NoteRequest | null>(null);
  const [editing, setEditing] = useState<{ subject: Subject | null } | null>(null);

  // ---- The card drawer's front card ----
  const front = useMemo(() => {
    if (asked === UNSORTED || data.subjects.some((s) => s.id === asked)) return asked!;
    // Otherwise the subject that needs studying most, else the last one studied.
    return (pickStudyNext(data.subjects, now)?.subject ?? data.subjects.at(-1))?.id ?? UNSORTED;
  }, [asked, data.subjects, now]);

  const showSubject = useCallback(
    (id: string) => {
      const href = `/?subject=${encodeURIComponent(id)}`;
      // On Today it's only a change of card: no need to ask the server for the page again.
      if (pathname === "/") window.history.replaceState(null, "", href);
      else router.push(href);
    },
    [pathname, router],
  );

  const value: ShellValue = {
    ...data,
    now,
    reload,
    setDeadlines: (deadlines: Deadline[]) => setData((d) => ({ ...d, deadlines })),
    front,
    showSubject,
    addPdf: (subjectId) => {
      target.current = subjectId;
      inputRef.current?.click();
    },
    uploading,
    writeNote: (request = {}) => setWriting(request),
    addSubject: () => setEditing({ subject: null }),
    renameSubject: (subject) => setEditing({ subject }),
    openDeadlines: () => setDeadlinesOpen(true),
    openSettings: () => setSettingsOpen(true),
  };

  return (
    <ShellContext.Provider value={value}>
      <div className={styles.shell}>
        <Sidebar />
        <main className={styles.main}>
          {uploadFailed && (
            <p className={styles.alert} role="alert">
              That file couldn&apos;t be added. Check that it&apos;s a PDF, then try again.
            </p>
          )}
          {children}
        </main>
      </div>

      <input ref={inputRef} type="file" accept="application/pdf" hidden onChange={onFile} />
      <SubjectChooser
        open={pending !== null}
        subjects={data.subjects}
        onChoose={(subjectId) => pending && upload(pending, subjectId)}
        onCancel={() => setPending(null)}
      />
      <SubjectDialog
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={(subject, added) => {
          setEditing(null);
          reload();
          if (added) showSubject(subject.id);
          else router.refresh(); // pages that show its name
        }}
      />
      <NotePeek />
      {writing && (
        <NoteDialog
          request={writing}
          subjects={data.subjects}
          onClose={() => setWriting(null)}
          onSaved={(note, full) => {
            setWriting(null);
            reload();
            if (full) router.push(`/notes?open=${note.id}&full=${note.id}`);
            else if (writing.onSaved) writing.onSaved(note);
            else if (!note.inbox) router.push(`/notes?open=${note.id}`);
            router.refresh(); // pages that list notes
          }}
        />
      )}
      <DeadlinesDialog open={deadlinesOpen} onOpenChange={setDeadlinesOpen} />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </ShellContext.Provider>
  );
}
