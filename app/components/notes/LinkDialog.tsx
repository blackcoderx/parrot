"use client";

import { useEffect, useRef, useState } from "react";
import { getJson, sendJson } from "@/components/api";
import { matchesFilter } from "@/components/search/filter";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { TextInput } from "@/components/ui/TextInput";
import type { Note, NoteSummary } from "@/types";
import styles from "./Notes.module.css";

const MAX_SHOWN = 30;

/**
 * Link a note to another: find it, then say why they belong together (optional, but it's what
 * makes the link worth following later). With `link`, changes or removes that link instead.
 */
export function LinkDialog({
  note,
  link,
  onClose,
  onChanged,
}: {
  note: Note;
  link: Note["links"][number] | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [notes, setNotes] = useState<NoteSummary[] | null>(null);
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<{ id: string; title: string } | null>(link);
  const [why, setWhy] = useState(link?.why ?? "");
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (link) return;
    getJson<NoteSummary[]>("/api/notes")
      .then((all) => setNotes(all.reverse()))
      .catch(() => setFailed(true));
  }, [link]);

  const linked = new Set([note.id, ...note.links.map((l) => l.id)]);
  const others = (notes ?? []).filter((n) => !linked.has(n.id));
  const shown = others.filter((n) => matchesFilter(`${n.title} ${n.excerpt}`, filter));

  const unlink = (to: string) =>
    fetch(`/api/notes/${note.id}/links?to=${to}`, { method: "DELETE" });

  async function send(request: Promise<Response>) {
    const res = await request.catch(() => null);
    if (res?.ok) onChanged();
    else setFailed(true);
  }

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={link ? "Edit link" : "Link a note"}
      className={styles.linker}
      initialFocus={inputRef}
    >
      {picked ? (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            // With no reason left, a link that's in the text needs nothing more.
            if (link?.in_text && !why.trim()) send(unlink(link.id));
            else send(sendJson(`/api/notes/${note.id}/links`, "PUT", { to: picked.id, why }));
          }}
        >
          <p className={styles.picked}>{picked.title}</p>
          <TextInput
            ref={inputRef}
            value={why}
            onValueChange={setWhy}
            maxLength={300}
            autoFocus
            placeholder="Why do they belong together? (optional)"
            aria-label="Why they're linked"
          />
          {failed && <Failed />}
          <div className={styles.bar}>
            {link?.in_text ? (
              <p className={styles.context}>To remove it, delete it from the text.</p>
            ) : link ? (
              <Button
                size="sm"
                variant="ghost"
                data-danger=""
                onClick={() => send(unlink(link.id))}
              >
                Remove link
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>
                Choose another
              </Button>
            )}
            <span className={styles.spacer} />
            <Button size="sm" variant="accent" type="submit">
              {link ? "Save" : "Link"}
            </Button>
          </div>
        </form>
      ) : (
        <div className={styles.form}>
          <TextInput
            ref={inputRef}
            type="search"
            value={filter}
            onValueChange={setFilter}
            placeholder="Find a note"
            aria-label="Find a note"
          />
          {failed && <Failed />}
          {notes && shown.length === 0 && (
            <p className={styles.empty}>
              {others.length === 0
                ? "There are no other notes to link yet."
                : "Nothing matches."}
            </p>
          )}
          <ul className={styles.choices}>
            {shown.slice(0, MAX_SHOWN).map((n) => (
              <li key={n.id}>
                <button className={styles.choice} onClick={() => setPicked(n)}>
                  {n.title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

function Failed() {
  return (
    <p className={styles.error} role="alert">
      That didn&apos;t work. Try again.
    </p>
  );
}
