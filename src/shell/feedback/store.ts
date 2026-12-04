import { useSyncExternalStore } from "react";

/**
 * Whether feedback mode is on. Shared by the header button (in the page's own
 * React tree) and the toolbar (in its own root at the end of <body>).
 */
let active = false;
const listeners = new Set<() => void>();

export function isFeedbackActive(): boolean {
  return active;
}

export function setFeedbackActive(next: boolean): void {
  if (next === active) return;
  active = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFeedbackActive(): boolean {
  return useSyncExternalStore(subscribe, isFeedbackActive, isFeedbackActive);
}

/** Remembers which draft this browser was working on (the draft itself lives on the server). */
const DRAFT_KEY = "commons.feedback.draft";

export function rememberedDraft(): string | null {
  try {
    return localStorage.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
}

export function rememberDraft(id: string | null): void {
  try {
    if (id) localStorage.setItem(DRAFT_KEY, id);
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Private mode or blocked storage: the newest draft is picked instead.
  }
}
