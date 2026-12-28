import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { addDays, dayInWords, dayName, daysBetween, isDay, localDay, longDate, msToMidnight } from "./dates";
import {
  applyOp,
  canRetry,
  errorText,
  firstDue,
  groups,
  reordered,
  schedule,
  scheduleInWords,
  sheetOf,
  splitRepeats,
  weekdayOf,
  type Op,
  type Sheet,
} from "./model";
import type { Item, Repeat } from "./types";

const item = (id: string, patch: Partial<Item> = {}): Item => ({
  id,
  text: id,
  day: "2026-12-27",
  done: false,
  doneDay: null,
  doneAt: null,
  createdAt: "",
  updatedAt: "",
  deletedAt: null,
  ...patch,
});
const sheet = (items: Item[], day = "2026-12-27"): Sheet => ({
  day,
  today: "2026-12-27",
  items,
  repeats: [],
});
const ids = (s: Sheet) => s.items.map((i) => i.id);

describe("days", () => {
  it("are the device's local date, late in the evening too", () => {
    expect(localDay(new Date(2026, 11, 31, 23, 59, 59))).toBe("2026-12-31");
    expect(localDay(new Date(2027, 0, 1, 0, 0, 0))).toBe("2027-01-01");
    expect(msToMidnight(new Date(2026, 11, 31, 23, 59, 50))).toBe(10_000);
  });

  it("step over month ends, leap days and clock changes", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    let day = "2026-01-01";
    for (let i = 0; i < 365; i++) day = addDays(day, 1);
    expect(day).toBe("2027-01-01");
    expect(daysBetween("2026-10-24", "2026-11-02")).toBe(9);
  });

  it("accepts only real days", () => {
    expect(isDay("2026-12-27")).toBe(true);
    for (const bad of ["2026-02-30", "2026-1-1", "today", "", null]) expect(isDay(bad)).toBe(false);
  });

  it("have plain names", () => {
    expect(dayName("2026-12-28", "2026-12-27")).toBe("Tomorrow");
    expect(dayName("2026-12-30", "2026-12-27")).toBe("Wednesday");
    expect(longDate("2026-12-27", "2026-12-27")).toBe("Sunday 27 December");
    expect(longDate("2027-01-01", "2026-12-27")).toBe("Friday 1 January 2027");
    expect(dayInWords("2026-12-25", "2026-12-27")).toBe("Fri 25 Dec");
  });
});

describe("changes shown at once", () => {
  it("add once, however often it is applied", () => {
    const op: Op = { kind: "add", id: "new", text: "New", day: "2026-12-27" };
    expect(ids(applyOp(applyOp(sheet([item("a")]), op), op))).toEqual(["a", "new"]);
  });

  it("tick, move, delete and bring back in place", () => {
    const start = sheet([item("a"), item("b"), item("c")]);
    const ticked = applyOp(start, { kind: "tick", id: "b", text: "b", done: true, today: "2026-12-27" });
    expect(groups(ticked).done.map((r) => r.key)).toEqual(["b"]);
    expect(groups(ticked, new Set(["b"])).open.map((r) => r.key)).toEqual(["a", "b", "c"]);
    const moved = applyOp(start, { kind: "edit", id: "a", day: "2026-12-28" });
    expect(groups(moved).open.map((r) => r.key)).toEqual(["b", "c"]);
    const gone = applyOp(start, { kind: "delete", id: "b", text: "b" });
    expect(ids(applyOp(gone, { kind: "restore", item: item("b"), index: 1 }))).toEqual(["a", "b", "c"]);
  });

  it("order the open ones only", () => {
    const start = sheet([item("a"), item("b"), item("old", { day: "2026-12-20" })]);
    const op: Op = { kind: "order", day: "2026-12-27", ids: ["b", "a"] };
    expect(ids(applyOp(start, op))).toEqual(["b", "a", "old"]);
    expect(reordered(["a", "b", "c"], "c", -1)).toEqual(["a", "c", "b"]);
    expect(reordered(["a", "b", "c"], "a", -1)).toBeNull();
  });

  it("add and stop a repeat on the days it is due", () => {
    const add: Op = { kind: "addRepeat", id: "r", text: "R", weekdays: [7], day: "2026-12-27" };
    const sunday = applyOp(sheet([]), add);
    expect(sunday.repeats).toHaveLength(1);
    expect(applyOp(sheet([], "2026-12-28"), add).repeats).toHaveLength(0);
    const stop: Op = { kind: "editRepeat", id: "r", today: "2026-12-27", endDay: "2026-12-26" };
    expect(applyOp(sunday, stop).repeats).toHaveLength(0);
    expect(applyOp({ ...sunday, day: "2026-12-20" }, stop).repeats).toHaveLength(1);
  });
});

it("left-overs show on today only", () => {
  const view = {
    day: "2026-12-27",
    today: "2026-12-27",
    open: [item("a")],
    done: [item("b", { day: "2026-12-20", done: true, doneDay: "2026-12-27", doneAt: "x" })],
    repeats: [],
    leftover: [item("c", { day: "2026-12-26" })],
  };
  const today = groups(sheetOf(view));
  expect(today.open.map((r) => r.key)).toEqual(["a"]);
  expect(today.leftover.map((i) => i.id)).toEqual(["c"]);
  expect(today.done.map((r) => r.key)).toEqual(["b"]);
  expect(groups({ ...sheetOf(view), today: "2026-12-28" }).leftover).toEqual([]);
});

describe("repeats in words", () => {
  it("names the usual ones and lists the rest", () => {
    expect(schedule([1, 2, 3, 4, 5, 6, 7])).toBe("Every day");
    expect(schedule([5, 4, 3, 2, 1])).toBe("Weekdays");
    expect(schedule([2])).toBe("Tuesdays");
    expect(schedule([1, 3, 5])).toBe("Mon, Wed and Fri");
    expect(scheduleInWords([6, 7])).toBe("on weekends");
    expect(weekdayOf("2026-12-27")).toBe(7);
    expect(firstDue([1], "2026-12-27")).toBe("2026-12-28");
    expect(firstDue([7], "2026-12-27")).toBe("2026-12-27");
  });

  it("knows which have ended", () => {
    const repeat = (id: string, endDay: string | null): Repeat => ({
      id,
      text: id,
      weekdays: [1],
      startDay: "2026-12-01",
      endDay,
      createdAt: "",
      updatedAt: "",
      deletedAt: null,
    });
    const all = [repeat("on", null), repeat("last", "2026-12-27"), repeat("off", "2026-12-26")];
    const { running, ended } = splitRepeats(all, "2026-12-27");
    expect(running.map((r) => r.id)).toEqual(["on", "last"]);
    expect(ended.map((r) => r.id)).toEqual(["off"]);
  });
});

it("errors are plain, and only offer another try when it could help", () => {
  expect(errorText(new TypeError("x"))).toMatch(/Tailscale/);
  expect(canRetry(new TypeError("x"))).toBe(true);
  expect(canRetry(new ApiError(503, "x", ""))).toBe(true);
  expect(canRetry(new ApiError(404, "not_found", ""))).toBe(false);
  expect(errorText(new ApiError(409, "too_many_items", "", { max: 200 }))).toContain("200");
  expect(errorText(new ApiError(418, "odd", ""))).toContain("odd");
});
