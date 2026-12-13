// @vitest-environment node
// That the lite file is current (rebuilt from the full one) is checked in build/riftbound-lite.test.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GLOSSARY, LEGENDS, legendKit, loadAllCards, plain, SNAPSHOT } from "./cards";
import FULL_RAW from "./data/cards.json";
import type { CardSnapshot } from "./model";

const FULL = FULL_RAW as unknown as CardSnapshot;
const APP = join(process.cwd(), "src", "apps", "riftbound");

describe("lazy card data (cards.lite.json up front, cards.json on demand)", () => {
  it("holds far fewer cards, each an exact copy of the official record", () => {
    expect(SNAPSHOT.cards.length).toBeLessThan(FULL.cards.length / 2);
    const full = new Map(FULL.cards.map((c) => [c.name, c]));
    for (const c of SNAPSHOT.cards) expect(c).toEqual(full.get(c.name));
    expect(SNAPSHOT.source).toEqual(FULL.source);
    expect(SNAPSHOT.domains).toEqual(FULL.domains);
  });

  it("gives every view the same answers as the full file: legends, their kits, the glossary", () => {
    const fullLegends = FULL.cards.filter((c) => c.type === "legend");
    expect(LEGENDS.map((c) => c.name)).toEqual(fullLegends.map((c) => c.name));
    for (const legend of LEGENDS) {
      const champ = legend.name.split(",")[0]!.trim();
      const fullKit = FULL.cards.filter(
        (c) =>
          c.type !== "legend" &&
          c.tags.includes(champ) &&
          (c.supertypes.includes("champion") || c.supertypes.includes("signature")),
      );
      expect(
        legendKit(legend).map((c) => c.name),
        legend.name,
      ).toEqual(fullKit.map((c) => c.name));
    }
    const fullGlossary = new Map<string, string>();
    for (const c of FULL.cards)
      for (const m of c.text.matchAll(/\[([A-Za-z][A-Za-z -]*?)(?: \d+)?\](?:\[>\])?\s*\(([^)]+)\)/g)) {
        const key = m[1]!.replace(/\s+\d+$/, "").trim();
        const r = plain(m[2]!.trim());
        const prev = fullGlossary.get(key);
        if (!prev || r.length < prev.length) fullGlossary.set(key, r);
      }
    expect(Object.fromEntries(GLOSSARY)).toEqual(Object.fromEntries(fullGlossary));
  });

  it("loads the full snapshot only through a dynamic import (a module request, not fetch)", async () => {
    const src = readFileSync(join(APP, "cards.ts"), "utf8");
    expect(src).not.toMatch(/^import [^\n]*data\/cards\.json/m);
    expect(src).toMatch(/import\("\.\/data\/cards\.json"\)/);
    const all = await loadAllCards();
    expect(all.cards.length).toBe(FULL.cards.length);
  });
});
