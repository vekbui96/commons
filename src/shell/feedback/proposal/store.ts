import { useSyncExternalStore } from "react";
import type { ProposalVisibility } from "../api";

/**
 * Which proposal form is open (null: none). Shared by the homepage row (in the
 * page's own React tree) and the form (in the feedback root at the end of <body>).
 */
export interface OpenProposal {
  visibility: ProposalVisibility;
  /** Gets focus back when the form closes. */
  returnTo: HTMLElement | null;
}

let open: OpenProposal | null = null;
const listeners = new Set<() => void>();

export function openProposal(next: OpenProposal | null): void {
  open = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const current = () => open;

export function useOpenProposal(): OpenProposal | null {
  return useSyncExternalStore(subscribe, current, current);
}
