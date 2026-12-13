/** All fixed wording on the page (data content lives in content/). */

export const TITLE = "Riftbound Matchup Companion";

export const INTRO =
  "Pick the legend you are facing. Everything below updates at once: what to know, their biggest threats, your sideboard and the game plan.";

export const DISCLAIMER_SHORT =
  "Unofficial fan tool. Card text comes from the official card gallery; advice is labelled by where it came from.";

export const DISCLAIMER = [
  'Riftbound Matchup Companion was created under Riot Games\' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.',
  "Card images load from Riot's own servers and stay Riot's property. Guides are summarised and linked, never copied: read them at the source.",
  "Tournament rules: you can't use electronic devices during a match. Between games you may read notes you made before the match, until opening hands are drawn; at high-level events those notes must be on paper. Your head judge has the final say.",
  "Nothing here is a matchup win rate unless it says so and cites real results. Advice marked AI analysis was reasoned from card text, not tested in games.",
];

export const STATUS_LABEL = {
  "verified-official": "Official",
  "creator-guide": "Creator guide",
  community: "Community data",
  "ai-analysis": "AI analysis",
  unverified: "Unverified",
} as const;

export const SOURCE_TYPE_LABEL = {
  official: "Official",
  "creator-guide": "Creator guide",
  "tournament-data": "Tournament data",
  community: "Community",
  "ai-analysis": "AI analysis",
} as const;

export const LEVEL_LABEL = { critical: "Critical", high: "High", medium: "Medium", low: "Low" } as const;

export const PRIORITY_LABEL = {
  remove: "Remove it when you can",
  "answer-if-cheap": "Answer it if it's cheap to",
  ignore: "Usually ignore it",
} as const;

export const SECTION_TITLES = {
  summary: "What I need to know",
  threats: "Biggest threats",
  sideboard: "Sideboard",
  mulligan: "Mulligan and battlefield",
  plan: "Game plan",
  composition: "Their deck",
  interactions: "Card interactions",
  format: "Format and ban list",
  sources: "Sources",
  about: "About this tool",
} as const;

export const STRATEGY_TITLES = {
  playstyle: "How they play",
  enemyWin: "How they win",
  myWin: "How I win",
  battlefield: "Battlefield",
  opening: "Opening hand",
  mulligan: "Mulligan",
  early: "Early game",
  mid: "Midgame",
  late: "Late game",
  mistakes: "Mistakes to avoid",
  tempo: "Aggressive or defensive",
  battlefields: "Contest, abandon or defend",
  interactions: "Legend and signature spell",
} as const;

export const NO_DATA = "No data yet.";

export const DIFFICULTY_LABEL = {
  favoured: "Favoured",
  even: "Even",
  unfavoured: "Unfavoured",
  unknown: "Not rated",
} as const;

export const DIFFICULTY_NOTE =
  "Difficulty is a qualitative call, and only made when a source supports it. No source rates this matchup yet.";

export const COMPOSITION_NOTE =
  "Typical deck lists and how often each card is played are not tracked yet. The cards below are the ones only this legend can play: its champion units and signature cards.";

export const G1_NOTE =
  "Game 1 uses your main deck: sideboarding starts in game 2. This is the plan for the next game.";
