import { findCard } from "./cards";
import type { BanList, DeckEntry, DeckVersion, FormatVersion, SideboardPlan, Swap } from "./model";

/** Card name to quantity. */
export type Counts = Map<string, number>;

export const toCounts = (entries: DeckEntry[]): Counts => {
  const m: Counts = new Map();
  for (const e of entries) m.set(e.card, (m.get(e.card) ?? 0) + e.qty);
  return m;
};

export const total = (c: Counts) => [...c.values()].reduce((a, b) => a + b, 0);

const add = (m: Counts, card: string, n: number) => {
  const v = (m.get(card) ?? 0) + n;
  if (v === 0) m.delete(card);
  else m.set(card, v);
};

/** A plan as editable counts: how many of each card come in and go out. */
export interface Swaps {
  ins: Counts;
  outs: Counts;
}

export const planSwaps = (plan: SideboardPlan | undefined): Swaps => ({
  ins: toCounts(plan?.ins ?? []),
  outs: toCounts(plan?.outs ?? []),
});

export function applyAlternative(sw: Swaps, alt: SideboardPlan["alternatives"][number]): Swaps {
  const ins = new Map(sw.ins);
  const outs = new Map(sw.outs);
  for (const x of alt.ins) add(ins, x.card, x.qty);
  for (const x of alt.outs) add(outs, x.card, x.qty);
  for (const x of alt.restore ?? []) add(outs, x.card, -Math.min(x.qty, outs.get(x.card) ?? 0));
  return { ins, outs };
}

export function bump(sw: Swaps, side: "ins" | "outs", card: string, delta: number): Swaps {
  const next = { ins: new Map(sw.ins), outs: new Map(sw.outs) };
  const m = next[side];
  const v = Math.max(0, (m.get(card) ?? 0) + delta);
  if (v === 0) m.delete(card);
  else m.set(card, v);
  return next;
}

export interface Result {
  main: Counts;
  sideboard: Counts;
}

/** The deck after sideboarding. Cards not available are clamped and reported by validate(). */
export function applySwaps(deck: DeckVersion, sw: Swaps): Result {
  const main = toCounts(deck.main);
  const sideboard = toCounts(deck.sideboard);
  for (const [card, n] of sw.outs) {
    const take = Math.min(n, main.get(card) ?? 0);
    add(main, card, -take);
    add(sideboard, card, take);
  }
  for (const [card, n] of sw.ins) {
    const take = Math.min(n, toCounts(deck.sideboard).get(card) ?? 0);
    add(sideboard, card, -take);
    add(main, card, take);
  }
  return { main, sideboard };
}

export type Severity = "error" | "warning" | "ok";

export interface Check {
  id: string;
  label: string;
  severity: Severity;
  detail: string;
}

/**
 * Every rule the request asks for, against the official deck-building rules.
 * "error" = not legal or not balanced; "warning" = can't be checked from the data.
 */
export function validate(deck: DeckVersion, sw: Swaps, format: FormatVersion, bans: BanList): Check[] {
  const r = format.rules;
  const { main, sideboard } = applySwaps(deck, sw);
  const checks: Check[] = [];
  const legend = findCard(deck.legend);
  const champ = findCard(deck.champion);
  const legendDomains = new Set(legend?.domains ?? []);
  const legendTag = deck.legend.split(",")[0]!.trim();

  const inN = total(sw.ins);
  const outN = total(sw.outs);
  checks.push({
    id: "balance",
    label: "Cards in = cards out",
    severity: inN === outN ? "ok" : "error",
    detail: inN === outN ? `${inN} in, ${outN} out.` : `${inN} in but ${outN} out: swaps are 1 for 1.`,
  });

  const missingOut = [...sw.outs].filter(([c, n]) => n > (toCounts(deck.main).get(c) ?? 0));
  const missingIn = [...sw.ins].filter(([c, n]) => n > (toCounts(deck.sideboard).get(c) ?? 0));
  checks.push({
    id: "owned",
    label: "Swaps use cards this deck has",
    severity: missingOut.length || missingIn.length ? "error" : "ok",
    detail:
      [
        ...missingIn.map(([c, n]) => `${n} ${c}: not in this version's sideboard (a suggested deck change).`),
        ...missingOut.map(([c, n]) => `${n} ${c}: not in this version's main deck.`),
      ].join(" ") || "Every card comes from this version's main deck or sideboard.",
  });

  const mainSize = total(main) + (champ ? 1 : 0);
  checks.push({
    id: "main-size",
    label: "Main deck size",
    severity: mainSize === r.mainDeckMin ? "ok" : "error",
    detail: `${mainSize} cards with the chosen champion; competition decks are exactly ${r.mainDeckMin}.`,
  });

  const sbSize = total(sideboard);
  checks.push({
    id: "sideboard-size",
    label: "Sideboard size",
    severity: sbSize <= r.sideboardMax ? "ok" : "error",
    detail: `${sbSize} of at most ${r.sideboardMax}.`,
  });

  const combined = new Map(main);
  for (const [c, n] of sideboard) combined.set(c, (combined.get(c) ?? 0) + n);
  if (champ) combined.set(champ.name, (combined.get(champ.name) ?? 0) + 1);
  const over = [...combined].filter(([c, n]) => {
    const card = findCard(c);
    if (card?.type === "rune") return false;
    const limit = card && /\[Unique\]/.test(card.text) ? 1 : r.copyLimit;
    return n > limit;
  });
  checks.push({
    id: "copies",
    label: "Copy limits",
    severity: over.length ? "error" : "ok",
    detail: over.length
      ? over.map(([c, n]) => `${n} ${c}`).join(", ") +
        ` (max ${r.copyLimit}, main deck and sideboard together).`
      : `No name over ${r.copyLimit} copies across main deck and sideboard.`,
  });

  const offDomain: string[] = [];
  const unknownDomain: string[] = [];
  for (const c of new Set([...main.keys(), ...sideboard.keys()])) {
    const card = findCard(c);
    if (!card) continue;
    const doms = card.domains.filter((d) => d !== "colorless");
    if (card.domains.length === 0) unknownDomain.push(c);
    else if (!doms.every((d) => legendDomains.has(d))) offDomain.push(c);
  }
  checks.push({
    id: "domains",
    label: "Domain identity",
    severity: offDomain.length ? "error" : unknownDomain.length ? "warning" : "ok",
    detail: offDomain.length
      ? `Outside ${deck.legend}'s domains: ${offDomain.join(", ")}.`
      : unknownDomain.length
        ? `The official data lists no domain for ${unknownDomain.join(", ")}, so it can't be checked here.`
        : `Every card fits ${[...legendDomains].join(" and ")}.`,
  });

  const champOk = !!champ && champ.supertypes.includes("champion") && champ.tags.includes(legendTag);
  checks.push({
    id: "champion",
    label: "Chosen champion",
    severity: champOk ? "ok" : "error",
    detail: champOk
      ? `${deck.champion} is a ${legendTag} champion unit.`
      : `${deck.champion} must be a champion unit with the ${legendTag} tag.`,
  });

  const sig = [...main].filter(([c]) => findCard(c)?.supertypes.includes("signature"));
  const sigCount = sig.reduce((a, [, n]) => a + n, 0);
  const badSig = sig.filter(([c]) => !findCard(c)?.tags.includes(legendTag));
  checks.push({
    id: "signature",
    label: "Signature cards",
    severity: sigCount <= r.signatureLimit && !badSig.length ? "ok" : "error",
    detail: badSig.length
      ? `${badSig.map(([c]) => c).join(", ")} belong to another champion.`
      : `${sigCount} of at most ${r.signatureLimit}.`,
  });

  const banned = new Set([...bans.cards, ...bans.battlefields]);
  const illegal = [
    ...main.keys(),
    ...sideboard.keys(),
    ...deck.battlefields,
    deck.legend,
    deck.champion,
  ].filter((c) => banned.has(c));
  checks.push({
    id: "bans",
    label: "Format legality",
    severity: illegal.length ? "error" : "ok",
    detail: illegal.length
      ? `Banned: ${[...new Set(illegal)].join(", ")}.`
      : `Nothing on the ${bans.effective} ban list.`,
  });

  const missing = [...main.keys(), ...sideboard.keys()].filter((c) => !findCard(c));
  if (missing.length)
    checks.push({
      id: "unknown",
      label: "Cards found in the card data",
      severity: "error",
      detail: `Not in the card data: ${missing.join(", ")}.`,
    });

  return checks;
}

const GROUP_ORDER = ["unit", "spell", "gear"];

/** The deck as text for copying: one "qty name" per line, in sections. */
export function exportList(deck: DeckVersion, result: Result): string {
  const lines: string[] = [];
  lines.push(`Legend: ${deck.legend}`);
  lines.push(`Champion: ${deck.champion}`);
  const groups = new Map<string, [string, number][]>();
  for (const [c, n] of result.main) {
    const t = findCard(c)?.type ?? "other";
    const key = GROUP_ORDER.includes(t) ? t : "other";
    groups.set(key, [...(groups.get(key) ?? []), [c, n]]);
  }
  const title: Record<string, string> = { unit: "Units", spell: "Spells", gear: "Gear", other: "Other" };
  lines.push(`Main deck (${total(result.main) + 1} with champion):`);
  for (const key of [...GROUP_ORDER, "other"]) {
    const g = groups.get(key);
    if (!g) continue;
    lines.push(`${title[key]}:`);
    for (const [c, n] of g.sort((a, b) => a[0].localeCompare(b[0]))) lines.push(`${n} ${c}`);
  }
  lines.push("Runes:");
  for (const r of deck.runes) lines.push(`${r.qty} ${r.card}`);
  lines.push("Battlefields:");
  for (const b of deck.battlefields) lines.push(`1 ${b}`);
  lines.push(`Sideboard (${total(result.sideboard)}):`);
  for (const [c, n] of [...result.sideboard].sort((a, b) => a[0].localeCompare(b[0])))
    lines.push(`${n} ${c}`);
  return lines.join("\n");
}

export const swapList = (m: Counts): Swap[] => [...m].map(([card, qty]) => ({ card, qty }));

/** "+1 Hush · +2 Akali, Silent · −2 Fiora, Victorious": the swaps on one line. */
export function swapLine(sw: Swaps): string {
  return [
    ...[...sw.ins].filter(([, n]) => n > 0).map(([c, n]) => `+${n} ${c}`),
    ...[...sw.outs].filter(([, n]) => n > 0).map(([c, n]) => `−${n} ${c}`),
  ].join(" · ");
}
