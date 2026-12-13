import type { Card, CardSnapshot } from "./model";
import raw from "./data/cards.lite.json";

/**
 * The cards the app needs up front: legends and their kits, every card the content names,
 * and the glossary's reminder cards (scripts/riftbound-lite.mjs, from the official
 * snapshot by scripts/riftbound-cards.mjs). About 300 of the 1,400 cards.
 */
export const SNAPSHOT = raw as unknown as CardSnapshot;

/**
 * The whole official snapshot, fetched as a separate module only when something needs a
 * card outside the lite file (no current view does; Phase 2 features will).
 */
export const loadAllCards = (): Promise<CardSnapshot> =>
  import("./data/cards.json").then((m) => m.default as unknown as CardSnapshot);

const BY_NAME = new Map(SNAPSHOT.cards.map((c) => [c.name, c]));

export function findCard(name: string): Card | undefined {
  return BY_NAME.get(name);
}

/** For content that must exist (tests check every reference). */
export function cardOrStub(name: string): Card {
  return (
    BY_NAME.get(name) ?? {
      id: "?",
      name,
      type: "other",
      supertypes: [],
      domains: [],
      energy: null,
      power: null,
      might: null,
      text: "",
      tags: [],
      set: "?",
      rarity: null,
      image: null,
      artist: null,
      printings: [],
      typeFrom: "missing",
    }
  );
}

export const LEGENDS: Card[] = SNAPSHOT.cards.filter((c) => c.type === "legend");

/** The champion name a legend belongs to ("Kennen" for "Kennen, Heart of the Tempest"). */
export function legendChampion(legend: Card): string {
  return legend.name.split(",")[0]!.trim();
}

/** Cards only this legend's decks can play: champion units and signature cards with its tag. */
export function legendKit(legend: Card): Card[] {
  const champ = legendChampion(legend);
  return SNAPSHOT.cards.filter(
    (c) =>
      c.type !== "legend" &&
      c.tags.includes(champ) &&
      (c.supertypes.includes("champion") || c.supertypes.includes("signature")),
  );
}

export const DOMAIN_NAMES: Record<string, string> = {
  fury: "Fury",
  calm: "Calm",
  mind: "Mind",
  body: "Body",
  chaos: "Chaos",
  order: "Order",
  colorless: "Colourless",
};

export const TYPE_NAMES: Record<string, string> = {
  unit: "Unit",
  spell: "Spell",
  gear: "Gear",
  legend: "Legend",
  battlefield: "Battlefield",
  rune: "Rune",
  other: "Other",
};

export function typeLine(c: Card): string {
  const sup = c.supertypes.filter((t) => t !== "basic").map((t) => t[0]!.toUpperCase() + t.slice(1));
  return [...sup, TYPE_NAMES[c.type] ?? c.type].join(" ");
}

/** Text segments for rendering: plain text, symbols and keywords. */
export type Segment =
  | { kind: "text"; text: string }
  | { kind: "might" }
  | { kind: "exhaust" }
  | { kind: "energy"; n: string }
  | { kind: "rune"; domain: string }
  | { kind: "keyword"; text: string };

export function segments(text: string): Segment[] {
  const out: Segment[] = [];
  const re = /\{might\}|\{exhaust\}|\{energy:(\d+)\}|\{rune:([a-z]+)\}|\[([A-Za-z][A-Za-z -]*?(?: \d+)?)\]/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ kind: "text", text: text.slice(last, m.index) });
    const tok = m[0];
    if (tok === "{might}") out.push({ kind: "might" });
    else if (tok === "{exhaust}") out.push({ kind: "exhaust" });
    else if (m[1] !== undefined) out.push({ kind: "energy", n: m[1] });
    else if (m[2] !== undefined) out.push({ kind: "rune", domain: m[2] });
    else out.push({ kind: "keyword", text: m[3]! });
    last = m.index! + tok.length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** Plain-language version of card text, for copying and screen readers. */
export function plain(text: string): string {
  return text
    .replace(/\{might\}/g, "Might")
    .replace(/\{exhaust\}/g, "Exhaust")
    .replace(/\{energy:(\d+)\}/g, (_, n: string) => `${n} energy`)
    .replace(/\{rune:rainbow\}/g, "1 power")
    .replace(/\{rune:([a-z]+)\}/g, (_, d: string) => `1 ${DOMAIN_NAMES[d] ?? d} power`);
}

const keywordBase = (k: string) => k.replace(/\s+\d+$/, "").trim();

/**
 * Keyword explanations, taken from the official reminder text printed on the cards
 * ("[Tank] (I must be assigned combat damage first.)"). Never written by hand.
 */
export const GLOSSARY: Map<string, string> = (() => {
  const found = new Map<string, string>();
  for (const c of SNAPSHOT.cards) {
    for (const m of c.text.matchAll(/\[([A-Za-z][A-Za-z -]*?)(?: \d+)?\](?:\[>\])?\s*\(([^)]+)\)/g)) {
      const key = keywordBase(m[1]!);
      const reminder = plain(m[2]!.trim());
      // Keep the shortest general reminder (numbers vary per card: "Shield 3").
      const prev = found.get(key);
      if (!prev || reminder.length < prev.length) found.set(key, reminder);
    }
  }
  return found;
})();

export function keywordsOf(c: Card): { keyword: string; meaning: string }[] {
  const seen = new Set<string>();
  const out: { keyword: string; meaning: string }[] = [];
  for (const m of c.text.matchAll(/\[([A-Za-z][A-Za-z -]*?)(?: \d+)?\]/g)) {
    const k = keywordBase(m[1]!);
    if (seen.has(k)) continue;
    seen.add(k);
    const meaning = GLOSSARY.get(k);
    if (meaning) out.push({ keyword: k, meaning });
  }
  return out;
}

/** Threat categories from the request, assigned by rules over the official text. */
export type ThreatCategory =
  "win" | "removal" | "counter" | "trick" | "wipe" | "resource" | "movement" | "engine" | "hidden";

export const CATEGORY_NAMES: Record<ThreatCategory, string> = {
  win: "Major win conditions",
  wipe: "Board wipes",
  removal: "Removal",
  counter: "Counterspells",
  trick: "Combat tricks",
  hidden: "Hidden cards and surprises",
  movement: "Movement and battlefield control",
  resource: "Resource generation",
  engine: "High-value engines",
};

export const CATEGORY_ORDER: ThreatCategory[] = [
  "win",
  "wipe",
  "removal",
  "counter",
  "trick",
  "hidden",
  "movement",
  "resource",
  "engine",
];

export function categorise(c: Card): ThreatCategory {
  const t = c.text;
  if (/Counter (a|an enemy) spell/i.test(t)) return "counter";
  if (/Do this \d+ times: Deal|Deal \d+ to each|each of up to two units|Kill all|Deal \d+ to all/i.test(t))
    return "wipe";
  const pump = /\+\d+ \{might\}/.test(t);
  const kills = /\bKill (a|an|one)\b|Deal \d+ to (a|an|up to one)|Return a unit|kill a unit/i.test(t);
  if (c.type !== "unit" && (kills || (!pump && /-\d+ \{might\}/.test(t)))) return "removal";
  if (/\[(Hidden|Ambush)\]/.test(t)) return "hidden";
  if (c.type !== "unit" && /\+\d+ \{might\}/.test(t)) return "trick";
  if (/score \d+ point/i.test(t)) return "win";
  if (c.type === "unit" && (c.might ?? 0) >= 6) return "win";
  if (/\[Ganking\]|\bmove (a|an|up to|any)|\bmove me\b/i.test(t)) return "movement";
  if (/\[Add\]|channel \d+ rune|ready (up to )?\d+ runes?|costs? .{0,40} less/i.test(t)) return "resource";
  if (c.type === "unit") return (c.might ?? 0) >= 5 ? "win" : "engine";
  return "engine";
}

/** When the opponent can play it, from the card's own timing keywords. */
export function timing(c: Card): string {
  const t = c.text;
  if (/\[Hidden\]/.test(t))
    return "Can be hidden face down for 1 power, then played later at reaction speed for 0 energy.";
  if (/\[Ambush\]/.test(t))
    return "Ambush: can be played as a reaction to a battlefield where they have units.";
  if (/\[Reaction\]/.test(t)) return "Any time, even in response to your spells and abilities.";
  if (/\[Action\]/.test(t)) return "On their turn, or in any showdown.";
  if (c.type === "legend") return "Always in play: it is their legend.";
  if (c.type === "unit" || c.type === "gear") return "On their own turn, in their main phase.";
  return "On their own turn, in their main phase.";
}

/** Energy and power the opponent needs to cast it. */
export function resourcesNeeded(c: Card): string {
  if (c.energy === null && c.power === null) return "No cost listed.";
  const parts: string[] = [];
  parts.push(`${c.energy ?? 0} energy`);
  const pw = c.power ?? 0;
  if (pw > 0) parts.push(`${pw} power`);
  return parts.join(" and ");
}

const uncounterable = (c: Card) => /can't be countered/i.test(c.text);

/**
 * Answers in my deck, matched by rules written from each answer's official text.
 * Counterspell rules are exact (cost limits); the rest say what to check.
 */
export const ANSWERS: { card: string; test: (threat: Card) => boolean; how: string }[] = [
  {
    card: "Defy",
    test: (c) => c.type === "spell" && (c.energy ?? 0) <= 4 && (c.power ?? 0) <= 1 && !uncounterable(c),
    how: "counters it (4 energy or less and 1 power or less)",
  },
  {
    card: "Hush",
    test: (c) => c.type === "spell" && (c.power ?? 0) >= 2 && !uncounterable(c),
    how: "counters it (power cost 2 or more)",
  },
  {
    card: "Not So Fast",
    test: (c) =>
      c.type === "spell" &&
      !uncounterable(c) &&
      /\b(enemy unit|a unit|enemy gear|a gear|unit or gear)\b/i.test(c.text),
    how: "counters it if it chooses your unit or gear",
  },
  {
    card: "Decree of Focus",
    test: (c) => c.domains.includes("fury") && (c.type === "unit" || c.type === "spell"),
    how: "+4 Might to your unit fighting it (Fury)",
  },
  { card: "Hidden Blade", test: (c) => c.type === "unit", how: "kills it at a battlefield (they draw 2)" },
  { card: "Back Off", test: (c) => c.type === "unit", how: "stuns it for a combat" },
  { card: "Salvage", test: (c) => c.type === "gear", how: "kills it" },
  {
    card: "Tomb-Raider Barbara",
    test: (c) => c.type === "gear",
    how: "kills it once you have 7 or more runes",
  },
];
