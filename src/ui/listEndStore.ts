import { useSyncExternalStore, type ComponentType } from "react";

/** Which apps the list shows (an apps tab's filter). */
export type ListEndVisibility = "public" | "private";

export interface ListEndProps {
  visibility: ListEndVisibility;
}

/**
 * One optional last row the shell adds to each apps tab's list. Empty unless a
 * build-specific module fills it with setListEnd, so this file knows nothing
 * about what goes there. Rendered by ListEnd.tsx.
 */
let row: ComponentType<ListEndProps> | null = null;
const listeners = new Set<() => void>();

export function setListEnd(next: ComponentType<ListEndProps> | null): void {
  row = next;
  for (const listener of listeners) listener();
}

export function subscribeListEnd(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const listEnd = (): ComponentType<ListEndProps> | null => row;

/** True when a build module has set a last row (an empty list still shows it). */
export function useHasListEnd(): boolean {
  return useSyncExternalStore(subscribeListEnd, listEnd, listEnd) !== null;
}
