import { describe, expect, it } from "vitest";
import { CATEGORY_LABELS, DICTIONARY, termsOf } from "./dictionary";
import { compileMatcher, findHits } from "./terms";

describe("the dictionary", () => {
  it("has unique ids and a label for every category", () => {
    const ids = DICTIONARY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of DICTIONARY) expect(CATEGORY_LABELS[entry.category]).toBeTruthy();
  });

  it("never gives one term to two entries", () => {
    const owner = new Map<string, string>();
    const clashes: string[] = [];
    for (const entry of DICTIONARY) {
      const { loose, exact } = termsOf(entry);
      for (const term of [...loose.map((t) => t.toLowerCase()), ...exact]) {
        const before = owner.get(term);
        if (before && before !== entry.id) clashes.push(`${term}: ${before} / ${entry.id}`);
        owner.set(term, entry.id);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("matches every term of every entry in a sentence", () => {
    const misses: string[] = [];
    for (const entry of DICTIONARY) {
      const { loose, exact } = termsOf(entry);
      const matcher = compileMatcher(loose, exact);
      for (const term of [...loose, ...exact])
        if (findHits(`We use ${term} every day.`, matcher).length === 0) misses.push(`${entry.id}: ${term}`);
    }
    expect(misses).toEqual([]);
  });

  it("is a useful size", () => {
    expect(DICTIONARY.length).toBeGreaterThan(150);
  });
});
