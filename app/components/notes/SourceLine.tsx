import Link from "next/link";
import { ClipIcon, FileIcon } from "@/components/ui/icons";
import type { NoteSource } from "@/types";
import styles from "./Notes.module.css";

/** Where the note came from: a link while that still exists, otherwise just its name. */
export function SourceLine({ source }: { source: NoteSource }) {
  const content = (
    <>
      {source.kind === "pdf" ? <FileIcon size={14} /> : <ClipIcon size={14} />}
      <span>{source.label}</span>
    </>
  );
  return source.href ? (
    <Link href={source.href} className={styles.source} title="Open where this came from">
      {content}
    </Link>
  ) : (
    <span className={styles.source} title="No longer in your library">
      {content}
    </span>
  );
}
