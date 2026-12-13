// Refresh the Riftbound card snapshot used by the Riftbound Matchup Companion
// (src/apps/riftbound/data/cards.json), and the trimmed copy the app loads up front
// (data/cards.lite.json, see riftbound-lite.mjs; `node scripts/riftbound-lite.mjs` rebuilds
// just that one after a content change).
//
//   node scripts/riftbound-cards.mjs            fetch the official card gallery, write the snapshot
//   node scripts/riftbound-cards.mjs --check    fetch and report what would change, write nothing
//   node scripts/riftbound-cards.mjs --from <file.html>   parse a saved copy of the gallery page
//
// Source: Riot's official Riftbound card gallery (one page, its embedded Next.js
// data holds every card). One request per run, by hand; the app never calls it at
// runtime. Card text and stats are copied; images stay on Riot's CDN (hotlinked,
// fan-content policy) and are never downloaded into the repo. Fails loudly if the
// page shape changes or the card count drops sharply, so a bad refresh never
// overwrites a good snapshot silently.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildLite, LITE_PATH, snapshotText, readContent } from "./riftbound-lite.mjs";

const GALLERY = "https://playriftbound.com/en-us/card-gallery/";
const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "apps",
  "riftbound",
  "data",
  "cards.json",
);

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const fromIdx = args.indexOf("--from");

async function loadHtml() {
  if (fromIdx >= 0) return readFileSync(args[fromIdx + 1], "utf8");
  const res = await fetch(GALLERY, {
    headers: { "user-agent": "riftbound-companion-snapshot/1 (manual refresh)" },
  });
  if (!res.ok) throw new Error(`gallery answered ${res.status}`);
  return res.text();
}

function nextData(html) {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) throw new Error("no __NEXT_DATA__ on the gallery page: the page shape changed");
  return JSON.parse(m[1]);
}

function findCards(node) {
  if (Array.isArray(node)) {
    if (node.length > 100 && node[0] && typeof node[0] === "object" && "cardType" in node[0]) return node;
    for (const v of node) {
      const r = findCards(v);
      if (r) return r;
    }
  } else if (node && typeof node === "object") {
    for (const v of Object.values(node)) {
      const r = findCards(v);
      if (r) return r;
    }
  }
  return null;
}

/** Rich text to plain text with symbol tokens: {might} {energy:2} {rune:calm} {exhaust}. */
export function plainText(html) {
  return html
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<\/p>\s*<p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/:rb_might:/g, "{might}")
    .replace(/:rb_exhaust:/g, "{exhaust}")
    .replace(/:rb_energy_(\d+):/g, "{energy:$1}")
    .replace(/:rb_rune_([a-z]+):/g, "{rune:$1}")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

const num = (f) => (f && f.value && typeof f.value.id === "number" ? f.value.id : null);

function normalise(c, championNames) {
  const types = (c.cardType.type || []).map((t) => t.id);
  const supertypes = (c.cardType.superType || []).map((t) => t.id);
  const tags = (c.tags && c.tags.tags) || [];
  // A few new cards have an empty type list in the gallery data; the official
  // image alt text ("Riftbound Spell: Hush. ...") still names it. Never guessed.
  const alt = (c.cardImage && c.cardImage.accessibilityText) || "";
  const altType = (alt.match(/^Riftbound ([A-Za-z]+):/) || [])[1];
  const type = types[0] || (altType && altType !== "None" ? altType.toLowerCase() : "other");
  let fullName = c.name;
  // A legend's name is "<champion>, <title>"; its tags can lead with a race
  // ("Yordle"), so take the tag that names a champion unit.
  const champTag = tags.find((t) => championNames.has(t)) || tags[0];
  if (type === "legend" && champTag) fullName = `${champTag}, ${c.name}`;
  else if (c.subtitle)
    fullName = `${c.name}, ${typeof c.subtitle === "string" ? c.subtitle : c.subtitle.value || c.subtitle.label}`;
  const text = c.text && c.text.richText ? plainText(c.text.richText.body || "") : "";
  const effect = c.effect && c.effect.richText ? plainText(c.effect.richText.body || "") : "";
  return {
    id: c.publicCode.replace(/\/.*$/, ""),
    name: fullName,
    type,
    supertypes,
    domains: (c.domain.values || []).map((d) => d.id),
    energy: num(c.energy),
    power: num(c.power),
    might: num(c.might),
    mightBonus: num(c.mightBonus),
    typeFrom: types[0] ? undefined : altType && altType !== "None" ? "image-alt-text" : "missing",
    text: effect ? `${text}\n${effect}`.trim() : text,
    tags,
    set: c.set.value.id,
    rarity: c.rarity && c.rarity.value ? c.rarity.value.id : null,
    image: c.cardImage ? c.cardImage.url : null,
    artist:
      c.illustrator && c.illustrator.values && c.illustrator.values[0] ? c.illustrator.values[0].label : null,
  };
}

/**
 * One record per card name. Reprints and alt arts share a name (and rules text,
 * give or take reminder text), so keep the base printing with the fullest text and
 * list every printing code, so a deck list written with any printing resolves.
 */
function dedupe(cards) {
  const isBase = (id) => /^[A-Z]+-\d{3}$/.test(id);
  const byName = new Map();
  for (const c of cards) {
    const prev = byName.get(c.name);
    if (!prev) {
      byName.set(c.name, { ...c, printings: [c.id] });
      continue;
    }
    prev.printings.push(c.id);
    const better =
      (isBase(c.id) && !isBase(prev.id)) ||
      (isBase(c.id) === isBase(prev.id) &&
        (c.text.length > prev.text.length || (c.text.length === prev.text.length && c.id < prev.id)));
    if (better) byName.set(c.name, { ...c, printings: prev.printings });
  }
  return [...byName.values()]
    .map((c) => ({ ...c, printings: [...new Set(c.printings)].sort() }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const html = await loadHtml();
const raw = findCards(nextData(html));
if (!raw) throw new Error("no card list in the gallery data: the page shape changed");
const championNames = new Set(
  raw.filter((c) => (c.cardType.superType || []).some((t) => t.id === "champion")).map((c) => c.name),
);
const cards = dedupe(raw.map((c) => normalise(c, championNames)));
for (const c of cards) {
  if (!c.id || !c.name || !c.type) throw new Error(`card without id/name/type: ${JSON.stringify(c)}`);
}

const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
if (prev && cards.length < prev.cards.length * 0.9 && !args.includes("--allow-shrink"))
  throw new Error(
    `card count fell from ${prev.cards.length} to ${cards.length}; refusing (use --allow-shrink if real)`,
  );

// Official domain icons (the colour coding the game itself uses).
const domains = {};
for (const c of raw)
  for (const d of c.domain.values || [])
    if (d.icon && d.icon.url && !domains[d.id]) domains[d.id] = { label: d.label, icon: d.icon.url };

const snapshot = {
  source: {
    name: "Riftbound official card gallery (Riot Games)",
    url: GALLERY,
    type: "official",
    fetchedAt: new Date().toISOString().slice(0, 10),
    printings: raw.length,
    sets: [...new Set(cards.map((c) => c.set))].sort(),
  },
  domains,
  cards,
};

if (prev) {
  const before = new Map(prev.cards.map((c) => [c.id, c]));
  const added = cards.filter((c) => !before.has(c.id)).map((c) => c.id);
  const changed = cards
    .filter((c) => before.has(c.id) && JSON.stringify(before.get(c.id)) !== JSON.stringify(c))
    .map((c) => c.id);
  const gone = prev.cards.filter((c) => !cards.some((n) => n.id === c.id)).map((c) => c.id);
  console.log(`added ${added.length}, changed ${changed.length} (errata?), removed ${gone.length}`);
  if (changed.length) console.log("changed:", changed.join(", "));
  if (gone.length) console.log("removed:", gone.join(", "));
}
console.log(`${cards.length} cards from ${raw.length} printings, sets ${snapshot.source.sets.join(" ")}`);
const lite = buildLite(snapshot, readContent());
console.log(`lite: ${lite.cards.length} cards`);
if (!checkOnly) {
  writeFileSync(OUT, snapshotText(snapshot));
  console.log(`wrote ${OUT}`);
  writeFileSync(LITE_PATH, snapshotText(lite));
  console.log(`wrote ${LITE_PATH}`);
}
