import { categorise, CATEGORY_ORDER, findCard, legendKit, type ThreatCategory } from "./cards";
import { SHEN_PLAN } from "./content/decks";
import { MATCHUPS } from "./content/matchups";
import { RESULTS } from "./content/results";
import { SOURCE_BY_ID, tournament } from "./content/sources";
import type {
  Card,
  DeckVersion,
  GameNumber,
  LegendResult,
  Matchup,
  Note,
  Provenance,
  SideboardPlan,
  StrategyKey,
  ThreatLevel,
  ThreatNote,
  TurnOrder,
} from "./model";

export interface Context {
  deck: DeckVersion;
  legend: Card;
  order: TurnOrder;
  game: GameNumber;
}

export interface Threat {
  card: Card;
  category: ThreatCategory;
  note?: ThreatNote;
  /** "kit": a champion or signature card only this legend can play; "named": a source names it. */
  origin: "kit" | "named" | "legend";
}

export interface Bullet {
  text: string;
  provenance?: Provenance;
  /** "tier": the field-wide tier line (shown as a chip); "threat": a "Watch for" line about `card`. */
  kind?: "tier" | "threat";
  card?: string;
}

export const matchupFor = (deck: DeckVersion, legend: Card): Matchup | undefined =>
  MATCHUPS.find((m) => m.myDeck === deck.deckId && m.enemyLegend === legend.name);

export const resultFor = (
  legend: Card,
): { result: LegendResult; sourceId: string; events: string[] } | undefined => {
  for (const r of RESULTS) {
    const hit = r.legends.find((l) => l.legend === legend.name);
    if (hit) return { result: hit, sourceId: r.sourceId, events: r.events };
  }
  return undefined;
};

export const applies = (n: Note, order: TurnOrder, game: GameNumber) =>
  (!n.when?.order || n.when.order === order) && (!n.when?.games || n.when.games.includes(game));

/** Deck-wide plan plus matchup notes, filtered to this turn order and game. */
export function strategy(ctx: Context, m: Matchup | undefined): Partial<Record<StrategyKey, Note[]>> {
  const out: Partial<Record<StrategyKey, Note[]>> = {};
  const keys = new Set<StrategyKey>([
    ...(Object.keys(SHEN_PLAN) as StrategyKey[]),
    ...(Object.keys(m?.strategy ?? {}) as StrategyKey[]),
  ]);
  for (const k of keys) {
    const notes = [
      ...(m?.strategy[k] ?? []),
      ...(ctx.deck.legend === "Shen, Eye of Twilight" ? (SHEN_PLAN[k] ?? []) : []),
    ].filter((n) => applies(n, ctx.order, ctx.game));
    if (notes.length) out[k] = notes;
  }
  return out;
}

const LEVEL_RANK: Record<ThreatLevel, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** The legend's threats: rated notes first, then everything only this legend can play. */
export function threats(legend: Card, m: Matchup | undefined): Threat[] {
  const out = new Map<string, Threat>();
  for (const note of m?.threats ?? []) {
    const card = findCard(note.card);
    if (!card) continue;
    const kit = card.tags.includes(legend.name.split(",")[0]!.trim());
    out.set(card.name, { card, category: categorise(card), note, origin: kit ? "kit" : "named" });
  }
  for (const card of legendKit(legend)) {
    if (!out.has(card.name)) out.set(card.name, { card, category: categorise(card), origin: "kit" });
  }
  out.set(legend.name, { card: legend, category: categorise(legend), origin: "legend" });
  const rank = (t: Threat) => (t.note ? LEVEL_RANK[t.note.level] : t.origin === "legend" ? 5 : 4);
  return [...out.values()].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) ||
      (b.card.energy ?? 0) - (a.card.energy ?? 0) ||
      a.card.name.localeCompare(b.card.name),
  );
}

/** The plans for this deck version, best match for the turn order first. */
export function plansFor(ctx: Context, m: Matchup | undefined): SideboardPlan[] {
  const mine = (m?.sideboard ?? []).filter((p) => p.deckVersion === ctx.deck.id);
  const score = (p: SideboardPlan) => (p.order === ctx.order ? 0 : p.order === "any" ? 1 : 2);
  return mine.filter((p) => score(p) < 2).sort((a, b) => score(a) - score(b));
}

/** The first sentence, at most 140 characters. */
export const short = (s: string) => {
  const first = s.split(/(?<=\.)\s/)[0] ?? s;
  return first.length > 140 ? `${first.slice(0, 137)}...` : first;
};

const swapText = (sw: { card: string; qty: number }[]) => sw.map((x) => `${x.qty} ${x.card}`).join(", ");

/** "What I need to know": at most five lines, each from a source. */
export function summary(ctx: Context, m: Matchup | undefined): Bullet[] {
  const out: Bullet[] = [...(m?.summary ?? []).filter((n) => applies(n, ctx.order, ctx.game))];
  const champ = ctx.legend.name.split(",")[0];

  const meta = resultFor(ctx.legend);
  if (meta) {
    const src = SOURCE_BY_ID.get(meta.sourceId);
    out.push({
      text: `${champ} is ${meta.result.tier === "Watch" ? "on the watch list" : `${meta.result.tier} tier`} after the bans: ${meta.result.matchWinPct}% match wins against the whole field (${meta.result.decks} decks, ${meta.events.join(" and ")}). Not a Shen matchup rate.`,
      provenance: tournament(src?.id ?? meta.sourceId),
      kind: "tier",
    });
  }

  const plan = strategy(ctx, m);
  const bf = plan.battlefield?.[0];
  if (bf) out.push({ text: bf.text, provenance: bf.provenance });

  const top = threats(ctx.legend, m)
    .filter((t) => t.note && LEVEL_RANK[t.note.level] <= 1)
    .slice(0, 2);
  for (const t of top)
    out.push({
      text: `Watch for ${t.card.name}: ${short(t.note!.why)}`,
      provenance: t.note!.provenance,
      kind: "threat",
      card: t.card.name,
    });

  if (ctx.game === 1) {
    out.push({ text: "Game 1: no sideboarding. Plan your game 2 swaps between games." });
  } else {
    const p = plansFor(ctx, m)[0];
    if (p && (p.ins.length || p.outs.length))
      out.push({
        text: `Sideboard in ${swapText(p.ins)}; out ${swapText(p.outs)}.`,
        provenance: p.provenance,
      });
    else if (p) out.push({ text: short(p.notes[0] ?? "No sideboard changes."), provenance: p.provenance });
    else out.push({ text: "No sideboard plan for this matchup yet: play the main deck or adjust it below." });
  }

  if (!m)
    out.push({ text: `No matchup notes for ${champ} yet. The threats below come from the card data only.` });
  return out.slice(0, 6);
}

/**
 * The summary as the page shows it: the tier line moves to a chip, and "Watch for" lines
 * are dropped when that card is among the threats listed right below. Wording is unchanged.
 */
export function condense(bullets: Bullet[], shownThreats: Threat[]): { tier?: Bullet; lines: Bullet[] } {
  const shown = new Set(shownThreats.map((t) => t.card.name));
  return {
    tier: bullets.find((b) => b.kind === "tier"),
    lines: bullets.filter((b) => b.kind !== "tier" && !(b.kind === "threat" && b.card && shown.has(b.card))),
  };
}
