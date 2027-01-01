"use client";

import { useEffect, useRef, useState } from "react";
import type { Deadline } from "@/types";
import { daysBetween, formatDay } from "./dates";
import styles from "./Deadlines.module.css";

// The count the calendar last showed, so the first look on a new day can turn that page over.
const SEEN_KEY = "parrot:wall-calendar";

/** What's printed on one page of the calendar. */
interface Face {
  id: string;
  title: string;
  due: string;
  days: number;
}

/**
 * A tear-off calendar hanging from a nail, counting the days to one deadline. When the count
 * changes (another deadline picked, or a new day) the old page flips up over the binding.
 * `isNext` marks the nearest deadline, the one whose count is remembered between days.
 */
export function TearOff({
  deadline,
  today,
  isNext,
}: {
  deadline: Deadline | null;
  today: string;
  isNext: boolean;
}) {
  const face: Face | null = deadline && {
    id: deadline.id,
    title: deadline.title,
    due: deadline.due,
    days: daysBetween(today, deadline.due),
  };

  // When the page's content changes, keep the old page around just long enough to flip it away.
  const faceKey = face ? `${face.id}|${face.title}|${face.days}` : "";
  const [shownKey, setShownKey] = useState(faceKey);
  const [shownFace, setShownFace] = useState(face);
  const [leaving, setLeaving] = useState<{ face: Face | null; n: number } | null>(null);
  if (shownKey !== faceKey) {
    setLeaving({ face: shownFace, n: (leaving?.n ?? 0) + 1 });
    setShownKey(faceKey);
    setShownFace(face);
  }

  // First look on a new day: flip yesterday's page away. Read once per mount (a ref, so Strict
  // Mode's second effect run sees the same value), and remember what's showing now.
  const seen = useRef<{ day: string; id: string; days: number } | null | undefined>(undefined);
  useEffect(() => {
    if (seen.current === undefined) {
      try {
        seen.current = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "null");
      } catch {
        seen.current = null;
      }
    }
    const last = seen.current;
    if (!face || !last || last.day === today || last.id !== face.id || last.days === face.days) {
      return;
    }
    const t = setTimeout(() => {
      seen.current = null; // once per mount
      setLeaving((l) => ({ face: { ...face, days: last.days }, n: (l?.n ?? 0) + 1 }));
    }, 450);
    return () => clearTimeout(t);
    // Only on arrival; later changes flip through the render-time comparison above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!face || !isNext) return;
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify({ day: today, id: face.id, days: face.days }));
    } catch {
      // Storage unavailable: the calendar just won't flip on arrival.
    }
  }, [isNext, today, face?.id, face?.days]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={styles.wall}>
      <svg className={styles.string} viewBox="0 0 200 42" aria-hidden>
        <path d="M40 40L100 7l60 33" />
        <circle cx="100" cy="7" r="4.5" />
      </svg>
      <div className={styles.binding}>{formatDay(today)}</div>
      <div className={styles.pad}>
        <Sheet face={face} />
        {leaving && (
          <Sheet key={leaving.n} face={leaving.face} onGone={() => setLeaving(null)} />
        )}
      </div>
    </div>
  );
}

/** One page of the pad. Given `onGone`, it's on its way out: decoration only. */
function Sheet({ face, onGone }: { face: Face | null; onGone?: () => void }) {
  const days = face?.days ?? 0;
  return (
    <div
      className={styles.sheet}
      data-leaving={onGone ? "" : undefined}
      onAnimationEnd={onGone}
      aria-hidden={onGone ? true : undefined}
    >
      <span className={styles.sheetTitle}>{face ? face.title : "Countdown"}</span>
      <span className={styles.number} data-word={!face || days === 0 || undefined}>
        {!face ? "–" : days === 0 ? "Today" : Math.abs(days)}
      </span>
      <span className={styles.caption}>
        {!face
          ? "nothing coming up"
          : days === 0
            ? "it's due"
            : `${Math.abs(days) === 1 ? "day" : "days"} ${days > 0 ? "left" : "ago"}`}
      </span>
      {face && <span className={styles.date}>{formatDay(face.due)}</span>}
    </div>
  );
}
