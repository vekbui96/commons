import type { ComponentType } from "react";

/**
 * One optional control the shell adds to every top bar, after the "Private"
 * badge (the homepage header and each app's top bar). Empty unless a
 * build-specific module fills it with setHeaderAction, so this file knows
 * nothing about what goes there. Rendered by HeaderAction.tsx.
 */
let action: ComponentType | null = null;
const listeners = new Set<() => void>();

export function setHeaderAction(next: ComponentType | null): void {
  action = next;
  for (const listener of listeners) listener();
}

export function subscribeHeaderAction(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const headerAction = (): ComponentType | null => action;
