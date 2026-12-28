import { afterEach, describe, expect, it, vi } from "vitest";
import { registry } from "@/registry/registry";
import { availableTabs, tabRegistry } from "@/tabs/registry";
import { buildCards, DEFAULT_HAND, findCards, groupCards } from "./catalog";
import { HAND_MAX, HAND_STORAGE_KEY, handOf, parsePins, resetPins, setPins } from "./pins";

const cards = buildCards(registry, availableTabs(tabRegistry, "private"));
const byKey = (key: string) => cards.find((c) => c.key === key);

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  resetPins();
});

describe("cards", () => {
  it("has every app and every tab that is a place, each once and each somewhere to go", () => {
    const keys = cards.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const { manifest } of registry) expect(keys).toContain(manifest.id);
    for (const tab of availableTabs(tabRegistry, "private"))
      if (tab.kind !== "apps") expect(keys).toContain(`tab-${tab.id}`);
    for (const card of cards) expect(Boolean(card.to) !== Boolean(card.href), card.key).toBe(true);
  });

  it("keeps Consulting and Profiles reachable, and Private check and Home off the front page", () => {
    expect(byKey("tab-consulting")).toMatchObject({ to: "/tab/consulting", group: "run" });
    expect(byKey("tab-profiles")).toMatchObject({ to: "/tab/profiles", group: "about" });
    expect(DEFAULT_HAND).toContain("tab-consulting");
    const aside = groupCards(cards).find((g) => g.id === "aside");
    expect(aside?.cards.map((c) => c.key).sort()).toEqual(["home", "private-check"]);
    expect(byKey("home")?.to).toBe("/apps/home");
    expect(DEFAULT_HAND).not.toContain("home");
  });

  it("every default card exists, and the hand holds them all", () => {
    expect(handOf(cards, null).map((c) => c.key)).toEqual(DEFAULT_HAND);
    expect(DEFAULT_HAND.length).toBeLessThanOrEqual(HAND_MAX);
  });

  it("starts with the to-do list in front, and Nexus one tap further", () => {
    expect(DEFAULT_HAND[Math.floor((DEFAULT_HAND.length - 1) / 2)]).toBe("todo");
    expect(byKey("todo")).toMatchObject({ name: "To do", to: "/apps/todo", group: "run" });
    expect(findCards(cards, "to do")[0]!.key).toBe("todo");
    expect(DEFAULT_HAND).not.toContain("nexus");
    expect(findCards(cards, "nexus")[0]!.key).toBe("nexus");
    // A hand someone chose stays as it is.
    expect(handOf(cards, ["nexus", "units"]).map((c) => c.key)).toEqual(["nexus", "units"]);
  });

  it("short lines fit the card", () => {
    for (const card of cards.filter((c) => c.group !== "more"))
      expect(card.line.length, card.key).toBeLessThanOrEqual(40);
  });

  it("an app nobody placed shows its own words under More", () => {
    const base = registry[0]!;
    const app = {
      ...base,
      manifest: { ...base.manifest, id: "brand-new", name: "New one", description: "D." },
    };
    expect(buildCards([app], [])[0]).toMatchObject({ name: "New one", line: "D.", group: "more" });
  });
});

describe("find", () => {
  it("puts names that start with the text first, and matches what an app does", () => {
    expect(findCards(cards, "pl")[0]!.key).toBe("plans");
    expect(findCards(cards, "temperature").map((c) => c.key)).toEqual(["units"]);
    expect(findCards(cards, "  RESUME ")[0]!.key).toBe("resume-tailor");
    expect(findCards(cards, "private check").map((c) => c.key)).toContain("private-check");
    expect(findCards(cards, "zzzz")).toEqual([]);
    expect(findCards(cards, "")).toHaveLength(cards.length);
  });
});

describe("pins", () => {
  it("reads a stored hand, and ignores a broken one", () => {
    expect(parsePins(null)).toBeNull();
    expect(parsePins("{")).toBeNull();
    expect(parsePins('["a",1]')).toBeNull();
    expect(parsePins('["a","a","b"]')).toEqual(["a", "b"]);
    expect(parsePins("[]")).toEqual([]);
  });

  it("drops a pinned app that is gone", () => {
    expect(handOf(cards, ["gone", "units"]).map((c) => c.key)).toEqual(["units"]);
  });

  it("stores the choice, and null clears it", () => {
    setPins(["units"]);
    expect(localStorage.getItem(HAND_STORAGE_KEY)).toBe('["units"]');
    setPins(null);
    expect(localStorage.getItem(HAND_STORAGE_KEY)).toBeNull();
  });
});
