"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { getJson } from "@/components/api";
import { hostOf } from "@/components/clips/links";
import { NoteIcon } from "@/components/reader/NoteIcon";
import { Menu } from "@/components/ui/Menu";
import { ChevronIcon, LinkIcon } from "@/components/ui/icons";
import type { SearchKind, SearchResult, Subject } from "@/types";
import { Snippet } from "./Snippet";
import styles from "./SearchDialog.module.css";

/** Fired by any "Search" button to open the dialog (Ctrl/⌘+K does the same). */
export const OPEN_SEARCH_EVENT = "parrot:search";

export function openSearch() {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

const noSubscribe = () => () => {};

/** "Ctrl K" (⌘K on a Mac). Which one depends on the browser, so it's null until hydration. */
export function useSearchShortcut(): string | null {
  return useSyncExternalStore(
    noSubscribe,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"),
    () => null,
  );
}

const KINDS: { value: SearchKind | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "note", label: "Notes" },
  { value: "highlight", label: "Highlights" },
  { value: "clip", label: "Web clips" },
];

/** Where a result opens: the note, the PDF at that spot, or the clip on the Web clips page. */
export function resultHref(r: SearchResult): string {
  if (r.kind === "idea") return r.inbox ? "/inbox" : `/notes?open=${r.id}`;
  return r.kind === "clip"
    ? `/clips?clip=${r.id}`
    : `/read/${r.document_id}?page=${r.page}&note=${r.id}`;
}

/**
 * Search every note, highlight and web clip, from anywhere (Ctrl/⌘+K). Mounted once in the root
 * layout. Results come from /api/search as you type; ↑/↓ move, Enter opens.
 */
export function SearchDialog() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // The extension's side panel (/ext) is a separate little window: no global search there.
  const enabled = pathname !== "/ext";

  useEffect(() => {
    if (!enabled) return;
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    }
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
    };
  }, [enabled]);

  return (
    <Dialog.Root open={open && enabled} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={styles.popup} aria-label="Search">
          {open && (
            <SearchBody
              onOpen={(href) => {
                setOpen(false);
                router.push(href);
              }}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SearchBody({ onOpen }: { onOpen: (href: string) => void }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<SearchKind | "all">("all");
  const [subject, setSubject] = useState<string>(""); // "" = every subject
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searched, setSearched] = useState(""); // the query `results` are for
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    getJson<Subject[]>("/api/subjects")
      .then(setSubjects)
      .catch(() => {});
  }, []);

  // Search as you type (debounced; a newer search cancels the one in flight).
  const q = query.trim();
  useEffect(() => {
    if (!q) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ q });
    if (kind !== "all") params.set("kind", kind);
    if (subject) params.set("subject", subject);
    const t = setTimeout(() => {
      fetch(`/api/search?${params}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
        .then((data: SearchResult[]) => {
          setResults(data);
          setSearched(q);
          setActive(0);
          setFailed(false);
        })
        .catch((err) => {
          if (err?.name !== "AbortError") setFailed(true);
        });
    }, 120);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [q, kind, subject]);

  // Keep the highlighted result in view while arrowing through the list.
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const shown = q ? results : [];
  const subjectName = (id: string | null) =>
    id === null ? "Unsorted" : (subjects.find((s) => s.id === id)?.name ?? null);

  function onKeyDown(e: React.KeyboardEvent) {
    // The subject menu has its own arrow and Enter keys.
    if ((e.target as HTMLElement).closest('[role="menu"], [aria-haspopup="menu"]')) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, shown.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && shown[active]) {
      e.preventDefault();
      onOpen(resultHref(shown[active]));
    }
  }

  return (
    <div className={styles.body} onKeyDown={onKeyDown}>
      <div className={styles.searchRow}>
        <SearchIcon />
        <input
          className={styles.input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search notes, highlights and web clips"
          aria-label="Search"
          autoFocus
          spellCheck={false}
        />
        <Dialog.Close className={styles.close} aria-label="Close">
          Esc
        </Dialog.Close>
      </div>

      <div className={styles.filters}>
        {KINDS.map((k) => (
          <button
            key={k.value}
            className={styles.chip}
            aria-pressed={kind === k.value}
            onClick={() => setKind(k.value)}
          >
            {k.label}
          </button>
        ))}
        {subjects.length > 0 && (
          <Menu.Root>
            <Menu.Trigger className={styles.subject} aria-label="Subject">
              <span>
                {subject === ""
                  ? "Every subject"
                  : subjectName(subject === "unsorted" ? null : subject)}
              </span>
              <ChevronIcon size={13} />
            </Menu.Trigger>
            <Menu.Popup>
              <Menu.RadioGroup value={subject} onValueChange={setSubject}>
                <Menu.RadioItem value="">Every subject</Menu.RadioItem>
                <Menu.Separator />
                {subjects.map((s) => (
                  <Menu.RadioItem key={s.id} value={s.id}>
                    {s.name}
                  </Menu.RadioItem>
                ))}
                <Menu.RadioItem value="unsorted">Unsorted</Menu.RadioItem>
              </Menu.RadioGroup>
            </Menu.Popup>
          </Menu.Root>
        )}
      </div>

      <ul className={styles.results} ref={listRef} role="listbox" aria-label="Results">
        {shown.map((r, i) => (
          <li key={`${r.kind}:${r.id}`} role="option" aria-selected={i === active}>
            <button
              className={styles.result}
              data-index={i}
              data-active={i === active || undefined}
              onMouseMove={() => setActive(i)}
              onClick={() => onOpen(resultHref(r))}
            >
              <KindIcon kind={r.kind} />
              <span className={styles.resultText}>
                <Snippet text={r.snippet} />
                <span className={styles.meta}>
                  {r.kind === "idea"
                    ? r.inbox
                      ? "Inbox"
                      : // The match may be the title itself; don't say it twice.
                        r.snippet.replace(/[\u0001\u0002]/g, "") === r.title
                        ? "Linked note"
                        : r.title
                    : r.kind === "clip"
                      ? `${hostOf(r.url)} · ${r.page_title}`
                      : `${r.document_title} · p. ${r.page}`}
                  {subjectName(r.subject_id) && ` · ${subjectName(r.subject_id)}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {!q ? null : failed ? (
        <p className={styles.hint}>Search isn&apos;t available right now.</p>
      ) : searched === q && shown.length === 0 ? (
        <p className={styles.hint}>Nothing matches “{q}”.</p>
      ) : null}

      {shown.length > 0 && (
        <div className={styles.footer}>
          <span>
            <kbd>↑ ↓</kbd> to move
          </span>
          <span>
            <kbd>Enter</kbd> to open
          </span>
        </div>
      )}
    </div>
  );
}

function KindIcon({ kind }: { kind: SearchResult["kind"] }) {
  if (kind === "idea") {
    return (
      <span className={styles.kind} data-kind="note" aria-label="Linked note">
        <LinkIcon size={15} />
      </span>
    );
  }
  if (kind === "note") {
    return (
      <span className={styles.kind} data-kind="note" aria-label="Note">
        <NoteIcon size={14} />
      </span>
    );
  }
  if (kind === "clip") {
    return (
      <span className={styles.kind} data-kind="clip" aria-label="Web clip">
        <GlobeIcon />
      </span>
    );
  }
  return (
    <span className={styles.kind} data-kind="highlight" aria-label="Highlight">
      <span className={styles.dot} />
    </span>
  );
}

export function SearchIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5S9.6 5.9 12 3.5z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
