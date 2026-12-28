/**
 * What was typed but isn't on the server yet, kept on this device so closing the page doesn't lose
 * it: the text in the box, and new to-dos that weren't confirmed. Nothing is sent from here by
 * itself; they come back as "Not saved" with a Try again.
 */
import { isDay } from "./dates";
import type { AddOp } from "./model";

export const STORAGE_KEY = "commons-todo-unsaved";

export interface Unsaved {
  draft: string;
  adds: AddOp[];
}

const isWeekdays = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length > 0 && v.every((d) => Number.isInteger(d) && d >= 1 && d <= 7);

function readAdd(value: unknown): AddOp[] {
  if (typeof value !== "object" || value === null) return [];
  const { kind, id, text, day, weekdays } = value as Record<string, unknown>;
  if (typeof id !== "string" || typeof text !== "string" || !isDay(day)) return [];
  if (kind === "add") return [{ kind, id, text, day }];
  return kind === "addRepeat" && isWeekdays(weekdays) ? [{ kind, id, text, day, weekdays }] : [];
}

export function readUnsaved(): Unsaved {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Unsaved> | null;
    return {
      draft: typeof value?.draft === "string" ? value.draft : "",
      adds: Array.isArray(value?.adds) ? value.adds.flatMap(readAdd) : [],
    };
  } catch {
    return { draft: "", adds: [] };
  }
}

export function writeUnsaved({ draft, adds }: Unsaved): void {
  try {
    if (draft === "" && adds.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft, adds }));
  } catch {
    // Storage is blocked: it stays on the page, just not past closing it.
  }
}
