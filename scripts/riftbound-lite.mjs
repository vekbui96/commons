// The trimmed card snapshot the Riftbound app loads up front (data/cards.lite.json).
// Built from the full snapshot (data/cards.json) by riftbound-cards.mjs; never hand-edited.
// src/apps/riftbound/cards.test.ts rebuilds it and fails if the file is out of date.
//
// It keeps, in the full file's order:
//   - every legend and every legend's champion units and signature cards (legendKit);
//   - every card named by a string literal in the app's content and rules (decks,
//     matchups, ban list, interactions, answers);
//   - for each keyword, the card carrying its shortest reminder text, so the glossary
//     built from the lite file is the same as the one built from the full file.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "apps", "riftbound");
export const FULL_PATH = join(APP_DIR, "data", "cards.json");
export const LITE_PATH = join(APP_DIR, "data", "cards.lite.json");

/** Files whose string literals may name cards. */
export const CONTENT_FILES = [
  "content/decks.ts",
  "content/matchups.ts",
  "content/format.ts",
  "content/results.ts",
  "cards.ts",
];

const DOMAIN_NAMES = {
  fury: "Fury",
  calm: "Calm",
  mind: "Mind",
  body: "Body",
  chaos: "Chaos",
  order: "Order",
  colorless: "Colourless",
};

/** Same as plain() in cards.ts: the glossary compares reminder lengths after it. */
function plain(text) {
  return text
    .replace(/\{might\}/g, "Might")
    .replace(/\{exhaust\}/g, "Exhaust")
    .replace(/\{energy:(\d+)\}/g, (_, n) => `${n} energy`)
    .replace(/\{rune:rainbow\}/g, "1 power")
    .replace(/\{rune:([a-z]+)\}/g, (_, d) => `1 ${DOMAIN_NAMES[d] ?? d} power`);
}

export function readContent() {
  return CONTENT_FILES.map((f) => readFileSync(join(APP_DIR, f), "utf8"));
}

export function buildLite(snapshot, sources) {
  const cards = snapshot.cards;
  const names = new Set(cards.map((c) => c.name));
  const keep = new Set();

  const legends = cards.filter((c) => c.type === "legend");
  const champs = new Set(legends.map((c) => c.name.split(",")[0].trim()));
  for (const c of legends) keep.add(c.name);
  for (const c of cards)
    if (
      c.type !== "legend" &&
      (c.supertypes.includes("champion") || c.supertypes.includes("signature")) &&
      c.tags.some((t) => champs.has(t))
    )
      keep.add(c.name);

  for (const src of sources)
    for (const m of src.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`([^`$\\]*)`/g)) {
      const s = (m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, "$1");
      if (names.has(s)) keep.add(s);
    }

  // The glossary keeps the first card (in file order) with the shortest reminder per keyword.
  const best = new Map();
  for (const c of cards)
    for (const m of c.text.matchAll(/\[([A-Za-z][A-Za-z -]*?)(?: \d+)?\](?:\[>\])?\s*\(([^)]+)\)/g)) {
      const key = m[1].replace(/\s+\d+$/, "").trim();
      const len = plain(m[2].trim()).length;
      const prev = best.get(key);
      if (!prev || len < prev.len) best.set(key, { len, name: c.name });
    }
  for (const { name } of best.values()) keep.add(name);

  return {
    source: snapshot.source,
    domains: snapshot.domains,
    cards: cards.filter((c) => keep.has(c.name)),
  };
}

/** File text for a snapshot, full or lite: one card per line. */
export function snapshotText(lite) {
  return JSON.stringify(lite, null, 0).replace(/},{"id"/g, '},\n{"id"') + "\n";
}

// node scripts/riftbound-lite.mjs: rebuild the lite file from the current full snapshot.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { writeFileSync } = await import("node:fs");
  const lite = buildLite(JSON.parse(readFileSync(FULL_PATH, "utf8")), readContent());
  writeFileSync(LITE_PATH, snapshotText(lite));
  console.log(`wrote ${LITE_PATH}: ${lite.cards.length} cards`);
}
