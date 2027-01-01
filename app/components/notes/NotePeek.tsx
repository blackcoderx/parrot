"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { getJson } from "@/components/api";
import type { Note } from "@/types";
import styles from "./NotePeek.module.css";

// Maths and Markdown come with it, so it loads with the first peek.
const Markdown = dynamic(() => import("@/components/reader/Markdown"), { ssr: false });

const WAIT = 350;
const GAP = 6;
const MARGIN = 8;

interface Peek {
  /** Null if it has been deleted. */
  note: Note | null;
  /** The link pointed at (one line of it, if it wraps). */
  at: DOMRect;
}

const linkUnder = (e: Event) =>
  e.target instanceof Element ? e.target.closest<HTMLElement>("[data-note-link]") : null;

/**
 * Links to notes, anywhere on the page: resting the mouse on one shows the note, and clicking one
 * goes to it. Anything with `data-note-link={id}` can be peeked at; it listens on the document
 * because the note editor's links aren't React's.
 */
export function NotePeek() {
  const router = useRouter();
  const [peek, setPeek] = useState<Peek | null>(null);

  useEffect(() => {
    let over: string | null = null;
    let timer: ReturnType<typeof setTimeout>;

    const hide = () => {
      clearTimeout(timer);
      over = null;
      setPeek(null);
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = linkUnder(e);
      const id = el?.dataset.noteLink ?? null;
      if (id === over) return;
      hide();
      if (!el || !id) return;
      over = id;
      timer = setTimeout(async () => {
        const note = await getJson<Note>(`/api/notes/${id}`).catch(() => null);
        const lines = [...el.getClientRects()];
        const at = lines.find((r) => e.clientY >= r.top && e.clientY <= r.bottom) ?? lines[0];
        if (over === id && at) setPeek({ note, at });
      }, WAIT);
    };
    const onClick = (e: MouseEvent) => {
      const link = linkUnder(e);
      if (!(link instanceof HTMLAnchorElement) || e.defaultPrevented || e.button !== 0) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      router.push(link.getAttribute("href")!);
    };

    const leave = ["pointerdown", "keydown", "scroll"] as const;
    document.addEventListener("pointerover", onOver);
    document.documentElement.addEventListener("pointerleave", hide);
    document.addEventListener("click", onClick);
    for (const type of leave) document.addEventListener(type, hide, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerover", onOver);
      document.documentElement.removeEventListener("pointerleave", hide);
      document.removeEventListener("click", onClick);
      for (const type of leave) document.removeEventListener(type, hide, true);
    };
  }, [router]);

  return peek && <PeekCard key={peek.note?.id} {...peek} />;
}

/** The note, just to read: the mouse passes through it, and long text fades out. */
function PeekCard({ note, at }: Peek) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    // The top layer, so it shows above a window the link is in.
    el.showPopover();
    const place = () => {
      const { offsetWidth: width, offsetHeight: height } = el;
      const left = Math.min(at.left, window.innerWidth - width - MARGIN);
      const below = at.bottom + GAP;
      const fits = below + height + MARGIN <= window.innerHeight;
      el.style.left = `${Math.max(MARGIN, left)}px`;
      el.style.top = `${fits ? below : Math.max(MARGIN, at.top - GAP - height)}px`;
      el.toggleAttribute("data-clipped", el.scrollHeight > el.clientHeight + 1);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => observer.disconnect();
  }, [at]);

  return (
    <div ref={ref} popover="manual" role="tooltip" className={styles.peek}>
      <div className={styles.content}>
        {note ? (
          <>
            {note.title && (
              <h2 className={styles.title}>
                <Markdown inline>{note.title}</Markdown>
              </h2>
            )}
            {note.body ? (
              <div className={styles.text}>
                <Markdown breaks>{note.body}</Markdown>
              </div>
            ) : (
              <p className={styles.empty}>Nothing written yet.</p>
            )}
          </>
        ) : (
          <p className={styles.empty}>That note isn&apos;t here any more.</p>
        )}
      </div>
    </div>
  );
}
