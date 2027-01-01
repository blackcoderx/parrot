// Calendar-day arithmetic for deadlines and the Today heading. Days are local YYYY-MM-DD
// strings. Names are fixed English rather than the locale's, so the server render and the
// browser's hydration agree.

const DAY_MS = 86_400_000;
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The reader's local calendar day, YYYY-MM-DD. */
export function localDay(now: number): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A YYYY-MM-DD day as UTC midnight, so day differences ignore daylight-saving shifts. */
function utc(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days from `today` to `due`; negative once it has passed. */
export function daysBetween(today: string, due: string): number {
  return Math.round((utc(due) - utc(today)) / DAY_MS);
}

/** "Thu 7 Jan" */
export function formatDay(day: string): string {
  const d = new Date(utc(day));
  return `${WEEKDAYS[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}`;
}

/** "Thursday 7 January" */
export function formatLongDay(day: string): string {
  const d = new Date(utc(day));
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** The month a day falls in, YYYY-MM. */
export const monthOf = (day: string) => day.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** "January 2027" */
export function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** The days a month's page shows: whole weeks, Monday first, so it may start and end outside it. */
export function monthGrid(month: string): string[] {
  const first = utc(`${month}-01`);
  const lead = (new Date(first).getUTCDay() + 6) % 7;
  const length = Math.round((utc(`${addMonths(month, 1)}-01`) - first) / DAY_MS);
  const cells = Math.ceil((lead + length) / 7) * 7;
  return Array.from({ length: cells }, (_, i) =>
    new Date(first + (i - lead) * DAY_MS).toISOString().slice(0, 10),
  );
}

/** "today", "1 day", "6 days", "yesterday", "3 days ago" */
export function countLabel(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "1 day";
  if (days > 1) return `${days} days`;
  return days === -1 ? "yesterday" : `${-days} days ago`;
}
