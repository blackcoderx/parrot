"use client";

import { useState } from "react";
import { PageHeader } from "@/components/shell/PageHeader";
import { useShell } from "@/components/shell/ShellContext";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { PlusIcon } from "@/components/ui/icons";
import { FileRow } from "./FileRow";
import { useFiles, type FileDoc } from "./useFiles";
import styles from "./Files.module.css";

/** Every PDF, most recently opened first, with a box to find one by name. */
export function FilesPage({ initialDocs }: { initialDocs: FileDoc[] }) {
  const { addPdf, uploading } = useShell();
  const { docs, rename, move, remove } = useFiles(initialDocs);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? docs.filter((d) => d.title.toLowerCase().includes(q)) : docs;

  return (
    <>
      <PageHeader title="Files">
        <Button variant="solid" onClick={() => addPdf()} disabled={uploading}>
          <PlusIcon />
          {uploading ? "Opening…" : "Add PDF"}
        </Button>
      </PageHeader>
      <div className={styles.page}>
        {docs.length > 0 && (
          <TextInput
            type="search"
            className={styles.search}
            placeholder="Find a file"
            aria-label="Find a file"
            value={query}
            onValueChange={setQuery}
          />
        )}
        {shown.length === 0 ? (
          <p className={styles.empty}>
            {docs.length === 0 ? "No files yet. Add a PDF to start reading." : "No files match."}
          </p>
        ) : (
          <ul className={styles.list}>
            {shown.map((doc) => (
              <FileRow
                key={doc.id}
                doc={doc}
                showSubject
                onRename={(title) => rename(doc.id, title)}
                onMove={(subjectId) => move(doc.id, subjectId)}
                onRemove={() => remove(doc.id)}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
