/**
 * /api/apps/todo/ as an in-memory fake with MADE-UP to-dos, following docs/api-contract.md.
 * Used by tests and stories.
 */
import { ApiError } from "@/api/client";
import type { TodoApi } from "./api";
import type { Day } from "./dates";
import { weekdayOf } from "./model";
import type { DayView, Item, Occurrence, Repeat } from "./types";

/** How the next requests go: `offline` never arrive; `lost` are done, but the answer never comes. */
export type FakeMode = "ok" | "offline" | "writes_offline" | "lost" | "error";

export interface FakeSeed {
  items?: (Pick<Item, "text" | "day"> & { doneDay?: Day })[];
  repeats?: Pick<Repeat, "text" | "weekdays" | "startDay">[];
}

export function createFakeTodo(seed: FakeSeed = {}, startMode: FakeMode = "ok") {
  const state = { mode: startMode };
  const calls: string[] = [];
  let clock = 0;
  const stamp = () => new Date(Date.UTC(2026, 11, 1) + clock++ * 1000).toISOString();
  const at = () => ({ createdAt: stamp(), updatedAt: stamp(), deletedAt: null });
  let items: Item[] = (seed.items ?? []).map(({ text, day, doneDay }, i) => ({
    id: `item-000${i}`,
    text,
    day,
    done: doneDay !== undefined,
    doneDay: doneDay ?? null,
    doneAt: doneDay === undefined ? null : stamp(),
    ...at(),
  }));
  const repeats: Repeat[] = (seed.repeats ?? []).map((r, i) => ({
    id: `repeat-000${i}`,
    endDay: null,
    ...r,
    ...at(),
  }));
  const ticks = new Map<string, string>();

  const fail = (status: number, error: string) => new ApiError(status, error, "/api/apps/todo/");
  async function answer<T>(name: string, write: boolean, work: () => T): Promise<T> {
    const { mode } = state;
    if (write) calls.push(name);
    await Promise.resolve();
    if (mode === "offline" || (mode === "writes_offline" && write)) throw new TypeError("Failed to fetch");
    if (mode === "error" && write) throw fail(500, "internal_error");
    const result = structuredClone(work());
    if (mode === "lost" && write) throw new TypeError("Failed to fetch");
    return result;
  }
  const item = (id: string, deletedToo = false): Item => {
    const found = items.find((i) => i.id === id && (deletedToo || i.deletedAt === null));
    if (!found) throw fail(404, "not_found");
    return found;
  };
  const repeat = (id: string, deletedToo = false): Repeat => {
    const found = repeats.find((r) => r.id === id && (deletedToo || r.deletedAt === null));
    if (!found) throw fail(404, "not_found");
    return found;
  };
  const occurrence = (r: Repeat, day: Day): Occurrence => {
    const doneAt = ticks.get(`${r.id} ${day}`) ?? null;
    const due =
      day >= r.startDay && (r.endDay === null || day <= r.endDay) && r.weekdays.includes(weekdayOf(day));
    return { repeatId: r.id, text: r.text, day, due, done: doneAt !== null, doneAt };
  };

  const api: TodoApi = {
    day: (day, today) =>
      answer("day", false, (): DayView => {
        const live = items.filter((i) => i.deletedAt === null);
        const old = live.filter((i) => !i.done && i.day < today);
        return {
          day,
          today,
          open: live.filter((i) => !i.done && i.day === day),
          done: live
            .filter((i) => i.done && i.doneDay === day)
            .sort((a, b) => a.doneAt!.localeCompare(b.doneAt!)),
          repeats: repeats
            .filter((r) => r.deletedAt === null)
            .map((r) => occurrence(r, day))
            .filter((o) => o.due || o.done),
          leftover: day === today ? old.sort((a, b) => a.day.localeCompare(b.day)) : [],
        };
      }),
    order: (day, ids) =>
      answer("order", true, () => {
        const open = items.filter((i) => i.deletedAt === null && !i.done && i.day === day);
        const place = (i: Item) => (ids.includes(i.id) ? ids.indexOf(i.id) : ids.length);
        const sorted = [...open].sort((a, b) => place(a) - place(b));
        items = [...items.filter((i) => !open.includes(i)), ...sorted];
        return { open: sorted, ignored: ids.filter((id) => !open.some((i) => i.id === id)) };
      }),
    addItem: ({ id, text, day }) =>
      answer(`add ${text}`, true, () => {
        const known = items.find((i) => i.id === id);
        if (known) return { item: known, duplicate: true };
        const made: Item = { id, text, day, done: false, doneDay: null, doneAt: null, ...at() };
        items.push(made);
        return { item: made, duplicate: false };
      }),
    patchItem: (id, { text, day, done, today }) =>
      answer(done === undefined ? "edit" : done ? "tick" : "untick", true, () => {
        const i = item(id);
        if (done !== undefined && done !== i.done)
          Object.assign(i, { done, doneDay: done ? today! : null, doneAt: done ? stamp() : null });
        if (day !== undefined && day !== i.day) {
          if (i.done) throw fail(409, "item_done");
          i.day = day;
          items = [...items.filter((x) => x !== i), i];
        }
        if (text !== undefined) i.text = text;
        return { item: i };
      }),
    deleteItem: (id) =>
      answer("delete", true, () => ({ item: Object.assign(item(id, true), { deletedAt: stamp() }) })),
    restoreItem: (id) =>
      answer("restore", true, () => ({ item: Object.assign(item(id, true), { deletedAt: null }) })),
    repeats: () => answer("repeats", false, () => repeats.filter((r) => r.deletedAt === null)),
    addRepeat: ({ id, text, weekdays, startDay }) =>
      answer(`addRepeat ${text}`, true, () => {
        const known = repeats.find((r) => r.id === id);
        if (known) return { repeat: known, duplicate: true };
        const made: Repeat = { id, text, weekdays, startDay, endDay: null, ...at() };
        repeats.push(made);
        return { repeat: made, duplicate: false };
      }),
    patchRepeat: (id, _today, patch) =>
      answer("editRepeat", true, () => ({ repeat: Object.assign(repeat(id), patch) })),
    deleteRepeat: (id) =>
      answer("deleteRepeat", true, () => ({
        repeat: Object.assign(repeat(id, true), { deletedAt: stamp() }),
      })),
    restoreRepeat: (id) =>
      answer("restoreRepeat", true, () => ({ repeat: Object.assign(repeat(id, true), { deletedAt: null }) })),
    tickRepeat: (id, day, done) =>
      answer(done ? "tickRepeat" : "untickRepeat", true, () => {
        const r = repeat(id);
        if (done && !occurrence(r, day).due) throw fail(409, "not_due");
        if (done) ticks.set(`${id} ${day}`, stamp());
        else ticks.delete(`${id} ${day}`);
        return { occurrence: occurrence(r, day) };
      }),
  };
  return {
    api,
    /** The writes that were sent, in order. */
    calls,
    setMode: (mode: FakeMode) => {
      state.mode = mode;
    },
    texts: () => items.filter((i) => i.deletedAt === null).map((i) => i.text),
  };
}

export const SAMPLE: FakeSeed = {
  items: [
    { text: "Water the plants", day: "2026-12-27" },
    { text: "Buy oat milk and coffee filters", day: "2026-12-27" },
    { text: "Book a table for Saturday", day: "2026-12-27" },
    { text: "Return the library books", day: "2026-12-25" },
    { text: "Post the parcel", day: "2026-12-27", doneDay: "2026-12-27" },
    { text: "Sweep the porch", day: "2026-12-26", doneDay: "2026-12-26" },
    { text: "Pack for the trip", day: "2026-12-28" },
  ],
  repeats: [
    { text: "Stretch for ten minutes", weekdays: [1, 2, 3, 4, 5, 6, 7], startDay: "2026-12-01" },
    { text: "Take the bins out", weekdays: [1, 4], startDay: "2026-12-01" },
  ],
};
