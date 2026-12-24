import { useSyncExternalStore } from "react";
import { DEFAULT_HAND, type Card } from "./catalog";

/**
 * Which cards are in the hand, on this device only (localStorage). Nothing stored = the default
 * hand. When storage is blocked the choice still works until the page closes, and `saved` says so.
 */
export const HAND_STORAGE_KEY = "commons-hand";
/** What fits in the fan at 1440px with every title readable. */
export const HAND_MAX = 9;

export interface Pins {
  /** Stored keys, or null for the default hand. */
  keys: readonly string[] | null;
  /** False when the last change could not be stored. */
  saved: boolean;
}

export function parsePins(raw: string | null): readonly string[] | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || !value.every((k): k is string => typeof k === "string")) return null;
    return [...new Set(value)].slice(0, HAND_MAX);
  } catch {
    return null;
  }
}

function read(): Pins {
  try {
    return { keys: parsePins(localStorage.getItem(HAND_STORAGE_KEY)), saved: true };
  } catch {
    return { keys: null, saved: true };
  }
}

let pins: Pins | null = null;
const listeners = new Set<() => void>();
const snapshot = (): Pins => (pins ??= read());

function onStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== HAND_STORAGE_KEY) return;
  pins = read();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function usePins(): Pins {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Stores a hand; null goes back to the default. */
export function setPins(keys: readonly string[] | null): void {
  let saved = true;
  try {
    if (keys === null) localStorage.removeItem(HAND_STORAGE_KEY);
    else localStorage.setItem(HAND_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    saved = false;
  }
  pins = { keys, saved };
  listeners.forEach((l) => l());
}

/** The cards in the hand, in order. A pinned app that no longer exists is left out. */
export function handOf(cards: readonly Card[], keys: readonly string[] | null): Card[] {
  return (keys ?? DEFAULT_HAND)
    .map((key) => cards.find((card) => card.key === key))
    .filter((card): card is Card => card !== undefined)
    .slice(0, HAND_MAX);
}

/** For tests. */
export function resetPins(): void {
  pins = null;
  listeners.forEach((l) => l());
}
