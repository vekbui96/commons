import { describe, expect, it } from "vitest";
import { listedApps } from "@/registry/registry";
import { availableTabs } from "@/tabs/registry";
import type { Item } from "./api";
import { OTHER_AREA, SHELL_AREA, areaFromRoute, areaGroups, routeOf } from "./areas";
import { boxFrom, intersect, scalesFor } from "./capture";
import { changesOf, editOf } from "./edits";
import { NO_NOTE, noteOf } from "./useDraft";

// Tests see every app and tab (both builds), like the private build.
const groups = areaGroups(listedApps(undefined, "private"), availableTabs(undefined, "private"));
const values = groups.flatMap((g) => g.options.map((o) => o.value));

describe("area options", () => {
  it("lists public and private apps, panel tabs, the shell and Other, without duplicates", () => {
    const labels = groups.map((g) => g.label);
    expect(labels).toEqual(["Public apps", "Private apps", "Tabs", "Everything else"]);
    expect(values).toContain("units");
    expect(values).toContain("server-map");
    expect(values).toContain("ops");
    expect(values.slice(-2)).toEqual([SHELL_AREA, OTHER_AREA]);
    expect(new Set(values).size).toBe(values.length);
    for (const value of values) expect(value).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe("areaFromRoute", () => {
  const tabs = availableTabs(undefined, "private");
  const at = (route: string) => areaFromRoute(route, groups, tabs).app;

  it("maps app routes to the app, panel tabs to the tab, and the homepage to the shell", () => {
    expect(at("#/apps/units")).toBe("units");
    expect(at("#/tab/ops/approvals")).toBe("ops");
    expect(at("#/")).toBe(SHELL_AREA);
    expect(at("")).toBe(SHELL_AREA);
    expect(at("#/tab/public")).toBe(SHELL_AREA);
  });

  it("falls back to Other for anything it doesn't know", () => {
    expect(at("#/apps/not-an-app")).toBe(OTHER_AREA);
    expect(at("#/somewhere")).toBe(OTHER_AREA);
    expect(areaFromRoute("#/apps/units", groups, tabs).part).toBeNull();
  });
});

describe("routeOf", () => {
  it("keeps the hash, drops any query, and stays printable ASCII within 500", () => {
    expect(routeOf("")).toBe("#/");
    expect(routeOf("#/apps/units")).toBe("#/apps/units");
    expect(routeOf("#/t/abc?k=secret")).toBe("#/t/abc");
    expect(routeOf("#/apps/a b")).toBe("#/apps/a%20b");
    expect(routeOf("#/x/é")).toBe("#/x/%C3%A9");
    expect(routeOf(`#/${"a".repeat(600)}`)).toHaveLength(500);
  });
});

describe("selection geometry", () => {
  it("builds a box from a drag in any direction", () => {
    expect(boxFrom(50, 40, 10, 20)).toEqual({ x: 10, y: 20, width: 40, height: 20 });
  });

  it("intersects boxes", () => {
    expect(intersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toEqual({
      x: 5,
      y: 5,
      width: 5,
      height: 5,
    });
    expect(intersect({ x: 0, y: 0, width: 5, height: 5 }, { x: 6, y: 0, width: 5, height: 5 })).toBeNull();
  });

  it("tries the sharp scale first, then 1x, and never exceeds 8192 px a side", () => {
    expect(scalesFor({ x: 0, y: 0, width: 400, height: 300 }, 2)).toEqual([2, 1]);
    expect(scalesFor({ x: 0, y: 0, width: 400, height: 300 }, 1)).toEqual([1]);
    expect(scalesFor({ x: 0, y: 0, width: 400, height: 300 }, 3)).toEqual([2, 1]);
    const tall = scalesFor({ x: 0, y: 0, width: 100, height: 6000 }, 2);
    for (const s of tall) expect(6000 * s).toBeLessThanOrEqual(8192);
  });
});

describe("review edits", () => {
  const item: Item = {
    id: "fbi_0000000000000001",
    batchId: "fbb_0000000000000001",
    position: 1,
    note: NO_NOTE,
    area: { app: "units", part: null },
    route: "#/apps/units",
    viewport: "desktop",
    screenshot: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };

  it("shows the placeholder note as empty", () => {
    expect(noteOf(item)).toBe("");
    expect(editOf(item)).toEqual({ note: "", app: "units", part: "" });
  });

  it("patches only what changed and never sends an empty note", () => {
    expect(changesOf(item, editOf(item))).toEqual({});
    expect(changesOf(item, { note: "  ", app: "units", part: "" })).toEqual({});
    expect(changesOf(item, { note: " Sample note ", app: "units", part: "" })).toEqual({
      note: "Sample note",
    });
    expect(changesOf(item, { note: "", app: "other", part: " Sample part " })).toEqual({
      area: { app: "other", part: "Sample part" },
    });
  });
});
