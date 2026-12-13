import { describe, expect, it } from "vitest";
import { findCard } from "./cards";
import FULL_RAW from "./data/cards.json";
import { DECK_VERSIONS, SHEN_INTERACTIONS, SHEN_PLAN, SHEN_V1, SHEN_V2 } from "./content/decks";
import { BAN_LIST, FORMAT } from "./content/format";
import { MATCHUPS } from "./content/matchups";
import { RESULTS } from "./content/results";
import { SOURCE_BY_ID, SOURCES } from "./content/sources";
import { planSwaps, toCounts, total, validate } from "./deck";
import type { Card, CardSnapshot, Provenance } from "./model";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ["verified-official", "creator-guide", "community", "ai-analysis", "unverified"];

function checkProvenance(p: Provenance | undefined, where: string): string[] {
  if (!p) return [`${where}: no provenance`];
  const errs: string[] = [];
  const src = SOURCE_BY_ID.get(p.sourceId);
  if (!src) errs.push(`${where}: unknown source ${p.sourceId}`);
  else if (!/^https:\/\//.test(src.url)) errs.push(`${where}: source has no https URL`);
  if (!ISO.test(p.lastVerified)) errs.push(`${where}: bad lastVerified`);
  if (p.format !== FORMAT.id) errs.push(`${where}: unknown format ${p.format}`);
  if (p.deckVersion && !DECK_VERSIONS.some((d) => d.id === p.deckVersion))
    errs.push(`${where}: unknown deck version`);
  if (!["high", "medium", "low"].includes(p.confidence)) errs.push(`${where}: bad confidence`);
  if (!STATUSES.includes(p.status)) errs.push(`${where}: bad status`);
  // AI analysis must be labelled as such, never as a stronger status.
  if (src?.type === "ai-analysis" && p.status !== "ai-analysis") errs.push(`${where}: analysis not labelled`);
  if (src?.type === "official" && p.status !== "verified-official")
    errs.push(`${where}: official source mislabelled`);
  return errs;
}

const SNAPSHOT = FULL_RAW as unknown as CardSnapshot;

// findCard reads the lite file, so every check below also proves the content's cards are in it.
const exists = (name: string) => (findCard(name) ? [] : [`card not in snapshot: ${name}`]);

describe("card snapshot (the full file)", () => {
  it("has the shape the app relies on", () => {
    expect(SNAPSHOT.source.type).toBe("official");
    expect(SNAPSHOT.source.url).toMatch(/^https:\/\/playriftbound\.com\//);
    expect(SNAPSHOT.source.fetchedAt).toMatch(ISO);
    expect(SNAPSHOT.cards.length).toBeGreaterThan(900);
    for (const d of ["fury", "calm", "mind", "body", "chaos", "order"])
      expect(SNAPSHOT.domains[d]?.icon).toMatch(/^https:\/\//);
    const bad = SNAPSHOT.cards.filter(
      (c: Card) =>
        !c.id ||
        !c.name ||
        !c.type ||
        !Array.isArray(c.domains) ||
        !Array.isArray(c.tags) ||
        (c.image !== null && !/^https:\/\/cmsassets\.rgpub\.io\//.test(c.image)),
    );
    expect(bad.map((c) => c.name)).toEqual([]);
  });

  it("has one record per name", () => {
    const names = SNAPSHOT.cards.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("format and ban list", () => {
  it("names only real cards and battlefields", () => {
    const missing = [...BAN_LIST.cards, ...BAN_LIST.battlefields, ...BAN_LIST.twoVsTwoOnly].flatMap(exists);
    expect(missing).toEqual([]);
    const bfs = BAN_LIST.battlefields.map((b) => findCard(b)!.type);
    expect(new Set(bfs)).toEqual(new Set(["battlefield"]));
  });

  it("matches the history of announcements", () => {
    const fromHistory = new Set(BAN_LIST.history.flatMap((h) => h.added));
    expect(fromHistory).toEqual(new Set([...BAN_LIST.cards, ...BAN_LIST.battlefields]));
    for (const h of BAN_LIST.history) expect(SOURCE_BY_ID.get(h.sourceId)?.type).toBe("official");
  });

  it("cites its rules", () => {
    for (const id of FORMAT.rules.sourceIds) expect(SOURCE_BY_ID.get(id)).toBeDefined();
  });
});

describe("deck versions", () => {
  it("reference only real cards", () => {
    const missing = DECK_VERSIONS.flatMap((d) =>
      [
        d.legend,
        d.champion,
        ...d.battlefields,
        ...[...d.main, ...d.sideboard, ...d.runes].map((e) => e.card),
      ].flatMap(exists),
    );
    expect(missing).toEqual([]);
  });

  it("have 40 cards with the champion, 12 runes, 3 battlefields and 10 sideboard cards", () => {
    for (const d of DECK_VERSIONS) {
      expect(total(toCounts(d.main)) + 1, d.id).toBe(40);
      expect(total(toCounts(d.runes)), d.id).toBe(12);
      expect(d.battlefields, d.id).toHaveLength(3);
      expect(total(toCounts(d.sideboard)), d.id).toBeLessThanOrEqual(FORMAT.rules.sideboardMax);
      expect(checkProvenance(d.provenance, d.id)).toEqual([]);
    }
  });

  it("the current list passes every rule; the pre-ban list fails only on the ban", () => {
    const v2 = DECK_VERSIONS.find((d) => d.id === SHEN_V2)!;
    const errs2 = validate(v2, planSwaps(undefined), FORMAT, BAN_LIST).filter((c) => c.severity === "error");
    expect(errs2).toEqual([]);
    const v1 = DECK_VERSIONS.find((d) => d.id === SHEN_V1)!;
    const errs1 = validate(v1, planSwaps(undefined), FORMAT, BAN_LIST).filter((c) => c.severity === "error");
    expect(errs1.map((c) => c.id)).toEqual(["bans"]);
    expect(errs1[0]!.detail).toContain("Zhonya's Hourglass");
  });
});

describe("matchups", () => {
  it("every recommendation has full source metadata", () => {
    const errs: string[] = [];
    for (const [k, notes] of Object.entries(SHEN_PLAN))
      for (const n of notes ?? []) errs.push(...checkProvenance(n.provenance, `plan.${k}`));
    for (const i of SHEN_INTERACTIONS) errs.push(...checkProvenance(i.provenance, "interaction"));
    for (const m of MATCHUPS) {
      for (const [k, notes] of Object.entries(m.strategy))
        for (const n of notes ?? []) errs.push(...checkProvenance(n.provenance, `${m.id}.${k}`));
      for (const n of m.summary) errs.push(...checkProvenance(n.provenance, `${m.id}.summary`));
      for (const t of m.threats) errs.push(...checkProvenance(t.provenance, `${m.id}.threat ${t.card}`));
      for (const p of m.sideboard) errs.push(...checkProvenance(p.provenance, `${m.id}.${p.id}`));
      for (const i of m.interactions) errs.push(...checkProvenance(i.provenance, `${m.id}.interaction`));
      if (m.difficulty.level !== "unknown")
        errs.push(...checkProvenance(m.difficulty.provenance, `${m.id}.difficulty`));
    }
    expect(errs).toEqual([]);
  });

  it("every referenced card exists in the snapshot", () => {
    const names: string[] = [];
    for (const notes of Object.values(SHEN_PLAN)) for (const n of notes ?? []) names.push(...(n.cards ?? []));
    for (const i of SHEN_INTERACTIONS) names.push(...i.cards);
    for (const m of MATCHUPS) {
      names.push(m.enemyLegend);
      for (const notes of Object.values(m.strategy))
        for (const n of notes ?? []) names.push(...(n.cards ?? []));
      names.push(...m.threats.map((t) => t.card));
      for (const p of m.sideboard)
        names.push(
          ...[
            ...p.ins,
            ...p.outs,
            ...p.alternatives.flatMap((a) => [...a.ins, ...a.outs, ...(a.restore ?? [])]),
          ].map((s) => s.card),
        );
    }
    expect([...new Set(names)].flatMap(exists)).toEqual([]);
    for (const m of MATCHUPS) expect(findCard(m.enemyLegend)?.type, m.id).toBe("legend");
  });

  it("sideboard plans balance and use only cards the deck version has", () => {
    const problems: string[] = [];
    for (const m of MATCHUPS)
      for (const p of m.sideboard) {
        const deck = DECK_VERSIONS.find((d) => d.id === p.deckVersion)!;
        const sw = planSwaps(p);
        if (total(sw.ins) !== total(sw.outs))
          problems.push(`${p.id}: ${total(sw.ins)} in, ${total(sw.outs)} out`);
        const errs = validate(deck, sw, FORMAT, BAN_LIST).filter(
          (c) => c.severity === "error" && c.id !== "bans",
        );
        problems.push(...errs.map((c) => `${p.id}: ${c.label}: ${c.detail}`));
      }
    expect(problems).toEqual([]);
  });

  it("current-version plans are legal after the swaps", () => {
    for (const m of MATCHUPS)
      for (const p of m.sideboard.filter((x) => x.deckVersion === SHEN_V2)) {
        const deck = DECK_VERSIONS.find((d) => d.id === SHEN_V2)!;
        expect(
          validate(deck, planSwaps(p), FORMAT, BAN_LIST).filter((c) => c.severity === "error"),
          p.id,
        ).toEqual([]);
      }
  });

  it("adapted plans are labelled as analysis; unchanged ones stay the creator's", () => {
    for (const m of MATCHUPS)
      for (const p of m.sideboard) {
        if (p.deckVersion === SHEN_V1) expect(p.provenance.status, p.id).toBe("creator-guide");
        if (p.notes.some((n) => n.startsWith("Adapted")))
          expect(p.provenance.status, p.id).toBe("ai-analysis");
      }
  });

  it("never states a numeric matchup win rate or a rated difficulty without a source", () => {
    const text = JSON.stringify(MATCHUPS);
    expect(text).not.toMatch(/\d+(\.\d+)?\s?%/);
    for (const m of MATCHUPS)
      if (m.difficulty.level !== "unknown") expect(m.difficulty.provenance).toBeDefined();
  });
});

describe("sources and results", () => {
  it("every source has an https link and known type", () => {
    for (const s of SOURCES) {
      expect(s.url, s.id).toMatch(/^https:\/\//);
      expect(s.url, s.id).not.toMatch(/github\.com/);
    }
  });

  it("tournament results name real legends and cite a source", () => {
    for (const r of RESULTS) {
      expect(SOURCE_BY_ID.get(r.sourceId)?.type).toBe("tournament-data");
      for (const l of r.legends) {
        expect(findCard(l.legend)?.type, l.legend).toBe("legend");
        expect(l.matchWinPct).toBeGreaterThan(0);
        expect(l.matchWinPct).toBeLessThan(100);
      }
    }
  });
});
