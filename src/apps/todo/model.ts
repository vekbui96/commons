/**
 * Pure logic: changes shown before the server has answered (an Op applied over what it last sent),
 * the groups on the page, and the wording. Nothing here talks to the network.
 */
import { ApiError } from "@/api/client";
import { addDays, dayInWords, type Day } from "./dates";
import type { DayView, Item, Occurrence, Repeat, Weekday } from "./types";

export const TEXT_MAX = 500;
export const EVERY_DAY: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];
export const WORKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5];
export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** A change on its way to the server. Every one can be sent again safely. */
export type Op =
  | { kind: "add"; id: string; text: string; day: Day }
  | { kind: "tick"; id: string; text: string; done: boolean; today: Day }
  | { kind: "edit"; id: string; text?: string; day?: Day }
  | { kind: "delete"; id: string; text: string }
  | { kind: "restore"; item: Item; index: number }
  | { kind: "order"; day: Day; ids: string[] }
  | { kind: "addRepeat"; id: string; text: string; weekdays: Weekday[]; day: Day }
  | { kind: "tickRepeat"; id: string; text: string; day: Day; done: boolean }
  | {
      kind: "editRepeat";
      id: string;
      today: Day;
      text?: string;
      weekdays?: Weekday[];
      endDay?: Day | null;
    }
  | { kind: "deleteRepeat"; id: string }
  | { kind: "restoreRepeat"; id: string };

export type AddOp = Extract<Op, { kind: "add" | "addRepeat" }>;
export const isAdd = (op: Op): op is AddOp => op.kind === "add" || op.kind === "addRepeat";

/** What a change is about, to drop what waits on an add that failed. */
export function subjectOf(op: Op): string | null {
  return op.kind === "order" ? null : op.kind === "restore" ? op.item.id : op.id;
}

/** ISO weekday of a day. */
export function weekdayOf(day: Day): Weekday {
  return new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
}

/** The first day on or after `from` that falls on one of the weekdays. */
export function firstDue(weekdays: readonly Weekday[], from: Day): Day {
  for (let n = 0; n < 7; n++) {
    const day = addDays(from, n);
    if (weekdays.includes(weekdayOf(day))) return day;
  }
  return from;
}

/** The viewed day as one flat list; `groups` sorts it into the page's groups by each item's own fields. */
export interface Sheet {
  day: Day;
  today: Day;
  items: Item[];
  repeats: Occurrence[];
}

export function sheetOf(view: DayView): Sheet {
  return {
    day: view.day,
    today: view.today,
    items: [...view.open, ...view.leftover, ...view.done],
    repeats: view.repeats,
  };
}

const newItem = (op: Extract<Op, { kind: "add" }>): Item => ({
  id: op.id,
  text: op.text,
  day: op.day,
  done: false,
  doneDay: null,
  doneAt: null,
  createdAt: "",
  updatedAt: "",
  deletedAt: null,
});

/** Shows a change on the viewed day. Safe on a day that already has it. */
export function applyOp(sheet: Sheet, op: Op): Sheet {
  const items = (next: Item[]): Sheet => ({ ...sheet, items: next });
  const repeats = (next: Occurrence[]): Sheet => ({ ...sheet, repeats: next });
  switch (op.kind) {
    case "add":
      return sheet.items.some((i) => i.id === op.id) ? sheet : items([...sheet.items, newItem(op)]);
    case "tick":
      return items(
        sheet.items.map((i) =>
          i.id !== op.id || i.done === op.done
            ? i
            : op.done
              ? { ...i, done: true, doneDay: op.today, doneAt: new Date().toISOString() }
              : { ...i, done: false, doneDay: null, doneAt: null },
        ),
      );
    case "edit": {
      const old = sheet.items.find((i) => i.id === op.id);
      if (!old) return sheet;
      const next = { ...old, text: op.text ?? old.text, day: op.day ?? old.day };
      return next.day === old.day
        ? items(sheet.items.map((i) => (i.id === op.id ? next : i)))
        : items([...sheet.items.filter((i) => i.id !== op.id), next]);
    }
    case "delete":
      return items(sheet.items.filter((i) => i.id !== op.id));
    case "restore": {
      if (sheet.items.some((i) => i.id === op.item.id)) return sheet;
      const next = [...sheet.items];
      next.splice(op.index, 0, op.item);
      return items(next);
    }
    case "order": {
      if (op.day !== sheet.day) return sheet;
      const place = (i: Item) => {
        const at = i.day === op.day && !i.done ? op.ids.indexOf(i.id) : -1;
        return at < 0 ? op.ids.length : at;
      };
      return items([...sheet.items].sort((a, b) => place(a) - place(b)));
    }
    case "addRepeat": {
      if (op.day > sheet.day || !op.weekdays.includes(weekdayOf(sheet.day))) return sheet;
      if (sheet.repeats.some((r) => r.repeatId === op.id)) return sheet;
      const added = { repeatId: op.id, text: op.text, day: sheet.day, due: true, done: false, doneAt: null };
      return repeats([...sheet.repeats, added]);
    }
    case "tickRepeat":
      if (op.day !== sheet.day) return sheet;
      return repeats(
        sheet.repeats.map((r) =>
          r.repeatId !== op.id || r.done === op.done
            ? r
            : { ...r, done: op.done, doneAt: op.done ? new Date().toISOString() : null },
        ),
      );
    case "editRepeat": {
      if (sheet.day < op.today) return sheet;
      const stopped = op.endDay != null && op.endDay < sheet.day;
      const off = op.weekdays !== undefined && !op.weekdays.includes(weekdayOf(sheet.day));
      return repeats(
        sheet.repeats.flatMap((r) => {
          if (r.repeatId !== op.id) return [r];
          if ((stopped || off) && !r.done) return [];
          return [{ ...r, text: op.text ?? r.text }];
        }),
      );
    }
    case "deleteRepeat":
      return repeats(sheet.repeats.filter((r) => r.repeatId !== op.id));
    case "restoreRepeat":
      return sheet;
  }
}

export type Row =
  { kind: "item"; key: string; item: Item } | { kind: "repeat"; key: string; repeat: Occurrence };

export const itemRow = (item: Item): Row => ({ kind: "item", key: item.id, item });
export const repeatRow = (repeat: Occurrence): Row => ({ kind: "repeat", key: repeat.repeatId, repeat });
export const isDone = (row: Row) => (row.kind === "item" ? row.item.done : row.repeat.done);
const doneAt = (row: Row) => (row.kind === "item" ? row.item.doneAt : row.repeat.doneAt) ?? "";

export interface Groups {
  /** Planned for the viewed day and not done (or ticked a moment ago), then its repeats. */
  open: Row[];
  leftover: Item[];
  done: Row[];
}

/** `settling`: ticked a moment ago; they keep their place so the list doesn't jump under the next tap. */
export function groups(sheet: Sheet, settling: ReadonlySet<string> = new Set()): Groups {
  const stays = (id: string, done: boolean) => !done || settling.has(id);
  const open = sheet.items.filter((i) => i.day === sheet.day && stays(i.id, i.done)).map(itemRow);
  const due = sheet.repeats.filter((r) => stays(r.repeatId, r.done) && (r.due || r.done)).map(repeatRow);
  const leftover =
    sheet.day === sheet.today ? sheet.items.filter((i) => i.day < sheet.today && stays(i.id, i.done)) : [];
  const done = [
    ...sheet.items.filter((i) => i.done && !settling.has(i.id) && i.doneDay === sheet.day).map(itemRow),
    ...sheet.repeats.filter((r) => r.done && !settling.has(r.repeatId)).map(repeatRow),
  ].sort((a, b) => doneAt(a).localeCompare(doneAt(b)));
  return { open: [...open, ...due], leftover, done };
}

/** The ids of the day's open items after moving one up (-1) or down (+1), or null at the end of the list. */
export function reordered(ids: readonly string[], id: string, by: -1 | 1): string[] | null {
  const from = ids.indexOf(id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

/** "Every day", "Weekdays", "Mondays", "Mon, Wed and Fri". */
export function schedule(weekdays: readonly Weekday[]): string {
  const days = [...new Set(weekdays)].sort();
  const same = (other: readonly Weekday[]) => days.join() === other.join();
  if (same(EVERY_DAY)) return "Every day";
  if (same(WORKDAYS)) return "Weekdays";
  if (same([6, 7])) return "Weekends";
  if (days.length === 1) return `${WEEKDAY_NAMES[days[0]! - 1]!}s`;
  const short = days.map((d) => WEEKDAY_NAMES[d - 1]!.slice(0, 3));
  return `${short.slice(0, -1).join(", ")} and ${short.at(-1)!}`;
}

/** For a sentence: "every day", "on weekdays", "on Mon, Wed and Fri". */
export function scheduleInWords(weekdays: readonly Weekday[]): string {
  const text = schedule(weekdays);
  if (text === "Every day") return "every day";
  return `on ${text === "Weekdays" || text === "Weekends" ? text.toLowerCase() : text}`;
}

/** Repeats still running (or not started yet), and the ones that have ended. */
export function splitRepeats(repeats: readonly Repeat[], today: Day): { running: Repeat[]; ended: Repeat[] } {
  const live = repeats.filter((r) => r.deletedAt === null);
  const over = (r: Repeat) => r.endDay !== null && r.endDay < today;
  return { running: live.filter((r) => !over(r)), ended: live.filter(over) };
}

export const quote = (text: string) => `“${text.length > 40 ? `${text.slice(0, 39).trimEnd()}…` : text}”`;

/** What didn't happen, for the message under a change that wasn't saved. */
export function opInWords(op: Op, today: Day): string {
  switch (op.kind) {
    case "add":
    case "addRepeat":
      return `${quote(op.text)} isn't saved`;
    case "tick":
    case "tickRepeat":
      return `${quote(op.text)} wasn't ${op.done ? "ticked off" : "unticked"}`;
    case "edit":
      return op.day ? `The move to ${dayInWords(op.day, today)} wasn't saved` : "Your change wasn't saved";
    case "delete":
      return `${quote(op.text)} wasn't deleted`;
    case "restore":
      return `${quote(op.item.text)} wasn't brought back`;
    case "order":
      return "The new order wasn't saved";
    case "editRepeat":
      return "The change to a repeating to-do wasn't saved";
    case "deleteRepeat":
      return "A repeating to-do wasn't deleted";
    case "restoreRepeat":
      return "A repeating to-do wasn't brought back";
  }
}

export class TimeoutError extends Error {
  constructor() {
    super("no answer in time");
    this.name = "TimeoutError";
  }
}

/** The server never answered (off the tailnet, asleep, restarting), so nothing else would get through either. */
export const isOffline = (error: unknown) => !(error instanceof ApiError);

/** Whether sending the same change again could work. */
export function canRetry(error: unknown): boolean {
  return (
    isOffline(error) ||
    (error instanceof ApiError &&
      (error.status >= 500 || error.status === 429 || error.status === 401 || error.status === 403))
  );
}

export function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) return "Commons didn't answer. Check that Tailscale is on.";
  const max = typeof error.body.max === "number" ? error.body.max : null;
  switch (error.code) {
    case "not_found":
      return "It was deleted, maybe on another device.";
    case "item_done":
      return "It's already ticked off. Untick it first.";
    case "not_due":
      return "It isn't due on that day any more.";
    case "repeat_ended":
      return "It has already ended. Add it again instead.";
    case "too_many_items":
      return `That day is full (${max ?? "too many"} open to-dos).`;
    case "too_many_open":
      return `There are too many open to-dos (${max ?? "the limit"}). Tick off or delete some first.`;
    case "too_many_repeats":
      return `There are too many repeating to-dos (${max ?? "the limit"}). Delete some old ones first.`;
    case "invalid_field":
      return error.body.field === "text"
        ? `Use 1 to ${TEXT_MAX} characters.`
        : `Commons didn't accept it (${String(error.body.field ?? "invalid")}).`;
    default:
      return `Commons couldn't do that (${error.code ?? error.status}).`;
  }
}
