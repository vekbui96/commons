/**
 * The Riftbound Matchup Companion's data model. Every entity is plain data in
 * this folder (data/*.ts and the card snapshot data/cards.json), so content can be
 * updated without touching the UI. Every recommendation carries a Provenance.
 */

/** One card from the official snapshot (scripts/riftbound-cards.mjs). Text is official. */
export interface Card {
  /** Base printing code, e.g. "VEN-148". */
  id: string;
  /** Full name: "Short, Subtitle" for champions, "<champion>, <title>" for legends. */
  name: string;
  type: "unit" | "spell" | "gear" | "legend" | "battlefield" | "rune" | "other" | string;
  supertypes: string[];
  /** Domain ids (fury, calm, mind, body, chaos, order; "colorless"). Empty = not listed. */
  domains: string[];
  energy: number | null;
  power: number | null;
  might: number | null;
  mightBonus?: number | null;
  /** Official ability text; symbols as {might} {energy:N} {rune:calm} {exhaust}. */
  text: string;
  tags: string[];
  set: string;
  rarity: string | null;
  /** Riot CDN image (hotlinked under the fan-content policy, never copied). */
  image: string | null;
  artist: string | null;
  printings: string[];
  /** Set when the official data had no type and it came from the official image alt text. */
  typeFrom?: "image-alt-text" | "missing";
}

export interface CardSnapshot {
  source: {
    name: string;
    url: string;
    type: "official";
    fetchedAt: string;
    printings: number;
    sets: string[];
  };
  /** Official domain names and icons. */
  domains: Record<string, { label: string; icon: string }>;
  cards: Card[];
}

/** Where a piece of information came from. */
export type SourceType = "official" | "creator-guide" | "tournament-data" | "community" | "ai-analysis";

/** How far to trust it. Shown as a label on every recommendation. */
export type Verification = "verified-official" | "creator-guide" | "community" | "ai-analysis" | "unverified";

export type Confidence = "high" | "medium" | "low";

export interface Source {
  id: string;
  title: string;
  url: string;
  type: SourceType;
  /** Who published it (a site or a creator's handle). */
  publisher: string;
  /** Date the source itself was published or last updated, if known. */
  published?: string;
  note?: string;
}

/** Attached to every recommendation, note, plan and threat rating. */
export interface Provenance {
  sourceId: string;
  /** YYYY-MM-DD the claim was last checked against its source and the card text. */
  lastVerified: string;
  /** FormatVersion id it applies to. */
  format: string;
  /** DeckVersion id it applies to (absent: not tied to one version). */
  deckVersion?: string;
  confidence: Confidence;
  status: Verification;
}

export interface BanList {
  id: string;
  name: string;
  effective: string;
  /** Which competitive circuit it covers. */
  circuit: string;
  /** Banned in Standard (and 2v2) constructed. Exact card names. */
  cards: string[];
  battlefields: string[];
  /** Banned in 2v2 only. */
  twoVsTwoOnly: string[];
  /** One entry per announcement that built the list. */
  history: { date: string; sourceId: string; added: string[] }[];
  notes: string[];
}

export interface DeckRules {
  mainDeckMin: number;
  copyLimit: number;
  signatureLimit: number;
  runeDeck: number;
  battlefields: number;
  sideboardMax: number;
  sourceIds: string[];
}

export interface FormatVersion {
  id: string;
  name: string;
  effective: string;
  sets: string[];
  banListId: string;
  rules: DeckRules;
  notes: string[];
}

export interface DeckEntry {
  card: string;
  qty: number;
}

export interface DeckVersion {
  id: string;
  deckId: string;
  label: string;
  date: string;
  status: "current" | "superseded";
  legend: string;
  champion: string;
  /** Main deck without the chosen champion (the champion makes 40). */
  main: DeckEntry[];
  sideboard: DeckEntry[];
  runes: DeckEntry[];
  battlefields: string[];
  provenance: Provenance;
  changes: string[];
}

export interface Deck {
  id: string;
  name: string;
  pilot: string;
  legend: string;
  /** Newest first. */
  versions: string[];
}

export type StrategyKey =
  | "playstyle"
  | "enemyWin"
  | "myWin"
  | "battlefield"
  | "opening"
  | "mulligan"
  | "early"
  | "mid"
  | "late"
  | "mistakes"
  | "tempo"
  | "battlefields"
  | "interactions";

export type TurnOrder = "first" | "second";
export type GameNumber = 1 | 2 | 3;

export interface Note {
  text: string;
  provenance: Provenance;
  /** Only shown when it applies: going first/second, or certain games. */
  when?: { order?: TurnOrder; games?: GameNumber[] };
  /** Cards it talks about (validated against the snapshot). */
  cards?: string[];
}

export interface Swap {
  card: string;
  qty: number;
  reason?: string;
}

export interface SideboardPlan {
  id: string;
  deckVersion: string;
  label: string;
  /** Applies when going first, second, or either. */
  order: TurnOrder | "any";
  ins: Swap[];
  outs: Swap[];
  /**
   * Other swaps the source mentions, not applied by default. Applying one adds its
   * ins and outs and takes the `restore` cards back off the outs list.
   */
  alternatives: { text: string; ins: Swap[]; outs: Swap[]; restore?: Swap[] }[];
  provenance: Provenance;
  notes: string[];
}

export type ThreatLevel = "critical" | "high" | "medium" | "low";

export interface ThreatNote {
  card: string;
  level: ThreatLevel;
  why: string;
  playAround: string;
  priority: "remove" | "answer-if-cheap" | "ignore";
  provenance: Provenance;
}

export interface CardInteraction {
  cards: string[];
  text: string;
  provenance: Provenance;
}

export interface Archetype {
  id: string;
  legend: string;
  name: string;
  description: string;
  provenance: Provenance;
}

export type Difficulty = "favoured" | "even" | "unfavoured" | "unknown";

export interface Matchup {
  id: string;
  myDeck: string;
  enemyLegend: string;
  archetype?: string;
  difficulty: { level: Difficulty; provenance?: Provenance };
  /** The 30-second summary (optional; built from the rest when absent). */
  summary: Note[];
  strategy: Partial<Record<StrategyKey, Note[]>>;
  threats: ThreatNote[];
  sideboard: SideboardPlan[];
  interactions: CardInteraction[];
  /** Why this matchup's data is thin or stale, shown up front. */
  caveats: string[];
}

export interface LegendResult {
  legend: string;
  tier: string;
  decks: number;
  /** Swiss match-win % against the whole field (not against any one deck). */
  matchWinPct: number;
  top32: number;
  bestFinish: string;
}

export interface TournamentResult {
  id: string;
  sourceId: string;
  events: string[];
  dates: string;
  players: number;
  decklists: number;
  method: string;
  legends: LegendResult[];
}
