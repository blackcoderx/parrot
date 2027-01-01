"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import { openSearch, useSearchShortcut } from "@/components/search/SearchDialog";
import { Button, buttonClass } from "@/components/ui/Button";
import { Menu } from "@/components/ui/Menu";
import { ConfirmDialog } from "@/components/ui/Modal";
import {
  CardsIcon,
  ChevronIcon,
  ClipIcon,
  DotsIcon,
  FileIcon,
  InboxIcon,
  NoteIcon,
  PanelIcon,
  PlusIcon,
  SearchIcon,
  TodayIcon,
} from "@/components/ui/icons";
import { useMediaQuery, useSidebarOpen } from "@/components/usePrefs";
import type { SubjectSummary } from "@/types";
import { AccountMenu } from "./AccountMenu";
import { useShell } from "./ShellContext";
import styles from "./Shell.module.css";

/** Below this the sidebar has no room beside the page, so it only ever opens over it. */
const NARROW = "(max-width: 820px)"; // keep in step with Shell.module.css

const LEAVE_MS = 220;
/** Ignore hovers just after collapsing, so it doesn't pop straight back open. */
const SETTLE_MS = 500;

/**
 * The sidebar. Open, it sits beside the page. Collapsed, only its icon is left: hovering that
 * floats the whole sidebar over the page until the mouse leaves, and clicking it opens it for
 * good. On a narrow screen a tap floats it instead.
 */
export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const shell = useShell();
  const shortcut = useSearchShortcut();
  const [open, setOpen] = useSidebarOpen();
  const narrow = useMediaQuery(NARROW);
  const pinned = open && !narrow;

  const [peek, setPeek] = useState(false);
  const inside = useRef(false);
  const menus = useRef(0); // menus open from the sidebar hold it in place
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const collapsedAt = useRef(0);
  const innerRef = useRef<HTMLButtonElement>(null);
  const outerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  function startPeek(e: React.PointerEvent) {
    if (e.pointerType !== "mouse" || narrow) return;
    clearTimeout(timer.current);
    if (e.timeStamp - collapsedAt.current > SETTLE_MS) setPeek(true);
  }
  function endPeek() {
    clearTimeout(timer.current);
    if (pinned || narrow) return;
    timer.current = setTimeout(() => {
      if (!inside.current && menus.current === 0) setPeek(false);
    }, LEAVE_MS);
  }
  function onMenu(menuOpen: boolean) {
    menus.current += menuOpen ? 1 : -1;
    if (!menuOpen) endPeek();
  }

  /** Keep the keyboard on the icon as it moves between the sidebar and the page. */
  function focusSoon(ref: React.RefObject<HTMLButtonElement | null>) {
    requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
  }

  function pin() {
    clearTimeout(timer.current);
    if (narrow) setPeek(true);
    else {
      setOpen(true);
      setPeek(false);
    }
    focusSoon(innerRef);
  }
  function collapse(e: { timeStamp: number }) {
    clearTimeout(timer.current);
    collapsedAt.current = e.timeStamp;
    inside.current = false;
    if (pinned) setOpen(false);
    setPeek(false);
    focusSoon(outerRef);
  }
  /** Leave the floating sidebar behind: after following a link, or opening a window. */
  function dismiss() {
    if (narrow) setPeek(false);
  }

  useEffect(() => {
    if (!peek) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && menus.current === 0) setPeek(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [peek]);

  const item = (href: string, icon: React.ReactNode, label: string, count?: string) => {
    const on = pathname === href;
    return (
      <Link
        href={href}
        className={styles.item}
        aria-current={on ? "page" : undefined}
        onClick={dismiss}
      >
        {icon}
        <span className={styles.itemText}>{label}</span>
        {count && <span className={styles.count}>{count}</span>}
      </Link>
    );
  };

  const floating = peek && !pinned;
  const subjects = [...shell.subjects].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <Button
        ref={outerRef}
        variant="ghost"
        icon
        className={styles.opener}
        onClick={pin}
        onPointerEnter={startPeek}
        onPointerLeave={endPeek}
        aria-label="Open sidebar"
        aria-expanded={floating}
      >
        <PanelIcon size={18} />
      </Button>

      {floating && narrow && <div className={styles.scrim} onClick={() => setPeek(false)} />}

      <nav
        aria-label="Main"
        className={styles.sidebar}
        data-peek={floating || undefined}
        onPointerEnter={() => {
          inside.current = true;
          clearTimeout(timer.current);
        }}
        onPointerLeave={() => {
          inside.current = false;
          endPeek();
        }}
      >
        <div className={styles.top}>
          {/* While the sidebar is floating, its logo sits where the icon was hovered, so a click
              without moving the mouse keeps it open. */}
          <button
            className={styles.logo}
            onClick={() => {
              if (floating && !narrow) return pin();
              router.push("/");
              dismiss();
            }}
            aria-label={floating && !narrow ? "Keep sidebar open" : "Parrot, go to Today"}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/parrot-logo.png" alt="" />
            <span>
              Parrot<span className={styles.dot}>.</span>
            </span>
          </button>
          <Button
            ref={innerRef}
            variant="ghost"
            icon
            className={styles.toggle}
            onClick={floating && !narrow ? pin : collapse}
            aria-label={floating && !narrow ? "Keep sidebar open" : "Collapse sidebar"}
            title={floating && !narrow ? "Keep sidebar open" : "Collapse sidebar"}
            aria-expanded
          >
            <PanelIcon size={18} />
          </Button>
        </div>

        <button
          className={styles.search}
          onClick={() => {
            dismiss();
            openSearch();
          }}
        >
          <SearchIcon />
          <span>Search</span>
          {shortcut && <kbd>{shortcut}</kbd>}
        </button>

        <div className={styles.scroll}>
          <div className={styles.group}>
            {item("/", <TodayIcon size={16} />, "Today")}
            {item("/inbox", <InboxIcon size={16} />, "Inbox", String(shell.inbox || ""))}
            {item("/notes", <NoteIcon size={16} />, "Notes", String(shell.notes || ""))}
            {item(
              "/flashcards",
              <CardsIcon size={16} />,
              "Flashcards",
              shell.due ? `${shell.due} due` : undefined,
            )}
            {item("/files", <FileIcon size={16} />, "Files", String(shell.files || ""))}
            {item("/clips", <ClipIcon size={16} />, "Web clips", String(shell.clips || ""))}
          </div>

          <Collapsible.Root defaultOpen className={styles.group}>
            <div className={styles.groupHead}>
              <Collapsible.Trigger className={styles.fold}>
                Subjects
                <ChevronIcon size={13} />
              </Collapsible.Trigger>
              <Button
                variant="ghost"
                size="sm"
                icon
                onClick={() => {
                  dismiss();
                  shell.addSubject();
                }}
                aria-label="Add a subject"
                title="Add a subject"
              >
                <PlusIcon size={16} />
              </Button>
            </div>
            <Collapsible.Panel className={styles.group}>
              {subjects.length === 0 && (
                <p className={styles.none}>Add what you&apos;re studying to sort your files.</p>
              )}
              {subjects.map((s) => (
                <SubjectItem
                  key={s.id}
                  subject={s}
                  on={pathname === "/" ? shell.front === s.id : pathname === `/subjects/${s.id}`}
                  onNavigate={dismiss}
                  onMenu={onMenu}
                />
              ))}
            </Collapsible.Panel>
          </Collapsible.Root>
        </div>

        <AccountMenu onMenu={onMenu} onNavigate={() => setPeek(false)} />
      </nav>
    </>
  );
}

/** A subject: click to pull its card on Today; ⋯ opens its page, renames or removes it. */
function SubjectItem({
  subject: s,
  on,
  onNavigate,
  onMenu,
}: {
  subject: SubjectSummary;
  on: boolean;
  onNavigate: () => void;
  onMenu: (open: boolean) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { showSubject, renameSubject, reload } = useShell();
  const [confirming, setConfirming] = useState(false);

  async function remove() {
    await fetch(`/api/subjects/${s.id}`, { method: "DELETE" }).catch(() => {});
    reload();
    if (pathname === `/subjects/${s.id}`) router.push("/");
    else router.refresh(); // its files are Unsorted now
  }

  return (
    <div className={styles.subject} data-on={on || undefined}>
      <button
        className={styles.subjectMain}
        aria-current={on || undefined}
        onClick={() => {
          showSubject(s.id);
          onNavigate();
        }}
        title={s.name}
      >
        {s.name}
      </button>
      {s.doc_count > 0 && (
        <span className={styles.count} title={`${s.doc_count} file${s.doc_count === 1 ? "" : "s"}`}>
          {s.doc_count}
        </span>
      )}
      <Menu.Root modal={false} onOpenChange={onMenu}>
        <Menu.Trigger
          className={buttonClass({ variant: "ghost", size: "sm", icon: true }, styles.more)}
          aria-label={`More for ${s.name}`}
          title="More"
        >
          <DotsIcon size={16} />
        </Menu.Trigger>
        <Menu.Popup>
          <Menu.Item onClick={() => router.push(`/subjects/${s.id}`)}>Open subject</Menu.Item>
          <Menu.Item onClick={() => renameSubject(s)}>Rename</Menu.Item>
          <Menu.Item danger onClick={() => setConfirming(true)}>
            Remove
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Remove “${s.name}”?`}
        onConfirm={remove}
      >
        {s.doc_count + s.note_count === 0
          ? "It has no files or notes."
          : "Its files and notes stay in your library as Unsorted, with every highlight and flashcard."}
      </ConfirmDialog>
    </div>
  );
}
