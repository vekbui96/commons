/**
 * Days as "YYYY-MM-DD" strings in the device's own calendar. Never via toISOString (that is UTC, a
 * different day in the evening); arithmetic is done in UTC, so clock changes can't
 * skip or repeat a day.
 */
export type Day = string;

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** The device's local date. */
export function localDay(now: Date): Day {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const utc = (day: Day) => new Date(`${day}T00:00:00Z`);

/** A real calendar day in the form this app uses. */
export function isDay(value: unknown): value is Day {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = utc(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(day: Day, n: number): Day {
  const date = utc(day);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** Whole days from `a` to `b`. */
export function daysBetween(a: Day, b: Day): number {
  return Math.round((utc(b).getTime() - utc(a).getTime()) / 86_400_000);
}

/** Milliseconds until the local date changes (at least one second). */
export function msToMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1000, next.getTime() - now.getTime());
}

const format = (day: Day, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(utc(day)).replace(",", "");

/** "Sunday 27 December", with the year only when it isn't this one. */
export function longDate(day: Day, today: Day): string {
  const year = day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return format(day, { weekday: "long", day: "numeric", month: "long", year });
}

/** "Fri 25 Dec". */
export function shortDate(day: Day): string {
  return format(day, { weekday: "short", day: "numeric", month: "short" });
}

/** "Today", "Tomorrow", "Yesterday", or the weekday. */
export function dayName(day: Day, today: Day): string {
  const n = daysBetween(today, day);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return format(day, { weekday: "long" });
}

/** For a sentence: "today", "tomorrow", "Fri 25 Dec". */
export function dayInWords(day: Day, today: Day): string {
  const n = daysBetween(today, day);
  return n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : shortDate(day);
}
