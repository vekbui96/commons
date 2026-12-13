import type { GameNumber, TurnOrder } from "./model";

/** Choices kept on this device only (localStorage); nothing leaves the browser. */
export interface Settings {
  legend: string | null;
  deckVersion: string;
  order: TurnOrder;
  game: GameNumber;
  quick: boolean;
  /** Manual sideboard edits, by `${deckVersion}|${legend}|${order}`. */
  edits: Record<string, { ins: [string, number][]; outs: [string, number][] }>;
}

export const STORE_NAME = "riftbound.companion.v1";

export const DEFAULTS = (deckVersion: string): Settings => ({
  legend: null,
  deckVersion,
  order: "first",
  game: 1,
  quick: false,
  edits: {},
});

export function load(deckVersion: string): Settings {
  try {
    const raw = localStorage.getItem(STORE_NAME);
    if (!raw) return DEFAULTS(deckVersion);
    const v = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULTS(deckVersion), ...v, edits: v.edits ?? {} };
  } catch {
    return DEFAULTS(deckVersion);
  }
}

export function save(s: Settings): void {
  try {
    localStorage.setItem(STORE_NAME, JSON.stringify(s));
  } catch {
    // Private mode or full storage: settings just don't persist.
  }
}
