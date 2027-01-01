"use client";

import { useState } from "react";
import { getJson, sendJson } from "@/components/api";
import { useShell } from "@/components/shell/ShellContext";
import { TrashIcon } from "@/components/TrashIcon";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { TextInput } from "@/components/ui/TextInput";
import { ChevronIcon, PencilIcon, PlusIcon } from "@/components/ui/icons";
import type { Deadline } from "@/types";
import {
  addMonths,
  countLabel,
  daysBetween,
  formatDay,
  formatMonth,
  localDay,
  monthGrid,
  monthOf,
} from "./dates";
import { TearOff } from "./TearOff";
import styles from "./Deadlines.module.css";

/**
 * Every deadline: a tear-off page counting down to the chosen one (the nearest to begin with),
 * the month with due days marked, and the list, where they're added, edited and removed.
 */
export function DeadlinesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Deadlines" className={styles.popup}>
      <Deadlines />
    </Modal>
  );
}

function Deadlines() {
  const { deadlines, setDeadlines, now } = useShell();
  const today = localDay(now);
  const upcoming = deadlines.filter((d) => d.due >= today);
  const past = deadlines.filter((d) => d.due < today).reverse(); // most recent first
  const next: Deadline | null = upcoming[0] ?? null;

  const [picked, setPicked] = useState<string | null>(null);
  const shown = deadlines.find((d) => d.id === picked) ?? next;
  const [month, setMonth] = useState(monthOf(shown?.due ?? today));
  // The form: a new deadline, the one being edited, or put away.
  const [form, setForm] = useState<{ deadline: Deadline | null } | null>(
    deadlines.length === 0 ? { deadline: null } : null,
  );

  function pick(d: Deadline) {
    setPicked(d.id);
    setMonth(monthOf(d.due));
  }

  function onSaved(saved: Deadline) {
    const rest = deadlines.filter((d) => d.id !== saved.id);
    setDeadlines(
      [...rest, saved].sort((a, b) => a.due.localeCompare(b.due) || a.created_at - b.created_at),
    );
    setForm(null);
    pick(saved);
  }

  async function remove(id: string) {
    if (form?.deadline?.id === id) setForm(null);
    setDeadlines(deadlines.filter((d) => d.id !== id)); // optimistic
    const res = await fetch(`/api/deadlines/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      getJson<Deadline[]>("/api/deadlines")
        .then(setDeadlines)
        .catch(() => {});
    }
  }

  const row = (d: Deadline) => {
    const days = daysBetween(today, d.due);
    return (
      <li key={d.id} className={styles.row} data-on={d.id === shown?.id || undefined}>
        <button
          className={styles.rowMain}
          aria-pressed={d.id === shown?.id}
          onClick={() => pick(d)}
        >
          <span className={styles.rowTitle}>{d.title}</span>
          <span className={styles.rowDate}>{formatDay(d.due)}</span>
          <span className={styles.rowDays} data-past={days < 0 || undefined}>
            {countLabel(days)}
          </span>
        </button>
        <span className={styles.rowActions}>
          <Button
            variant="ghost"
            size="sm"
            icon
            onClick={() => {
              pick(d);
              setForm({ deadline: d });
            }}
            aria-label={`Edit ${d.title}`}
            title="Edit"
          >
            <PencilIcon size={14} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon
            data-danger=""
            onClick={() => remove(d.id)}
            aria-label={`Remove ${d.title}`}
            title="Remove"
          >
            <TrashIcon size={14} />
          </Button>
        </span>
      </li>
    );
  };

  return (
    <div className={styles.content}>
      <div className={styles.top}>
        <TearOff deadline={shown} today={today} isNext={shown !== null && shown.id === next?.id} />

        <div className={styles.month}>
          <div className={styles.monthHead}>
            <span aria-live="polite">{formatMonth(month)}</span>
            <Button
              variant="ghost"
              size="sm"
              icon
              className={styles.prev}
              onClick={() => setMonth(addMonths(month, -1))}
              aria-label="Previous month"
            >
              <ChevronIcon size={16} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon
              className={styles.nextMonth}
              onClick={() => setMonth(addMonths(month, 1))}
              aria-label="Next month"
            >
              <ChevronIcon size={16} />
            </Button>
          </div>
          <div className={styles.grid}>
            {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
              <span key={d} className={styles.weekday} aria-hidden>
                {d}
              </span>
            ))}
            {monthGrid(month).map((day) => {
              const due = deadlines.filter((d) => d.due === day);
              const label = Number(day.slice(8));
              const look = {
                className: styles.day,
                "data-outside": monthOf(day) !== month || undefined,
                "data-today": day === today || undefined,
              };
              if (due.length === 0) {
                return (
                  <span key={day} {...look}>
                    {label}
                  </span>
                );
              }
              const names = `${formatDay(day)}: ${due.map((d) => d.title).join(", ")}`;
              // Clicking a day with several deadlines goes through them in turn.
              const at = due.findIndex((d) => d.id === shown?.id);
              return (
                <button
                  key={day}
                  {...look}
                  data-due=""
                  data-on={at >= 0 || undefined}
                  onClick={() => pick(due[(at + 1) % due.length])}
                  aria-label={names}
                  title={names}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {upcoming.length > 0 && <ul className={styles.list}>{upcoming.map(row)}</ul>}

      {form ? (
        <DeadlineForm
          key={form.deadline?.id ?? "new"}
          deadline={form.deadline}
          today={today}
          onSaved={onSaved}
          onCancel={deadlines.length > 0 ? () => setForm(null) : undefined}
        />
      ) : (
        <Button variant="ghost" className={styles.add} onClick={() => setForm({ deadline: null })}>
          <PlusIcon />
          Add deadline
        </Button>
      )}

      {past.length > 0 && (
        <section className={styles.past}>
          <h3>Past</h3>
          <ul className={styles.list}>{past.map(row)}</ul>
        </section>
      )}
    </div>
  );
}

/** Name and date on one line, to add a deadline or change one. */
function DeadlineForm({
  deadline,
  today,
  onSaved,
  onCancel,
}: {
  deadline: Deadline | null;
  today: string;
  onSaved: (d: Deadline) => void;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(deadline?.title ?? "");
  const [due, setDue] = useState(deadline?.due ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await (deadline
      ? sendJson(`/api/deadlines/${deadline.id}`, "PATCH", { title, due })
      : sendJson("/api/deadlines", "POST", { title, due })
    ).catch(() => null);
    setSaving(false);
    const body = await res?.json().catch(() => null);
    if (!res?.ok) setError(body?.error ?? "Couldn't save the deadline.");
    else onSaved(body as Deadline);
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <TextInput
        className={styles.formTitle}
        placeholder="What's due? e.g. Biology exam"
        aria-label="Deadline name"
        value={title}
        maxLength={80}
        required
        autoFocus
        onValueChange={setTitle}
      />
      <TextInput
        type="date"
        aria-label="Due date"
        value={due}
        min={deadline ? undefined : today}
        required
        onValueChange={setDue}
      />
      <Button type="submit" variant="accent" size="sm" disabled={saving}>
        {deadline ? "Save" : "Add"}
      </Button>
      {onCancel && (
        <Button size="sm" onClick={onCancel}>
          Cancel
        </Button>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
