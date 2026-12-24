import { setTabBadge } from "../tabBadges";
import type { TabBackground } from "@/tabs/types";
import { OPS_API_BASE, OPS_TAB_ID } from "./config";
import { loadOpsHub } from "./hubModule";

/**
 * The Ops chip badge while the Ops tab is NOT open (private build only; the
 * tab def's `background` imports this file, and the public build has no such
 * def). docs/ops-hub-contract.md, "Badge without mounting":
 *
 * - `fetchCount` at most every 5 minutes, only while the page is visible;
 *   stop on hidden, and on visible fetch once if the last count is older
 *   than 5 minutes.
 * - While the Ops panel has the hub mounted, its `ops-hub:count` events win
 *   and this poll stops (the element polls every 60 s itself).
 * - A failed count keeps the last badge (or none), silently.
 */

export const OPS_COUNT_INTERVAL_MS = 5 * 60_000;

interface Count {
  needsYou: number;
  stale: boolean;
  suggestions?: number;
}
type FetchCount = (opts: { apiBase: string; signal?: AbortSignal }) => Promise<Count>;

function fetchCountOf(mod: unknown): FetchCount | null {
  const f = (mod as { fetchCount?: unknown } | null)?.fetchCount;
  return typeof f === "function" ? (f as FetchCount) : null;
}

// ---- The panel's side: it says when the hub is mounted and what it counted.

let panelsMounted = 0;
let lastCountAt = Number.NEGATIVE_INFINITY;
const panelListeners = new Set<() => void>();

function notifyPanel(): void {
  panelListeners.forEach((l) => l());
}

/** The Ops panel calls this when the hub is mounted; call the result when it goes. */
export function opsPanelMounted(): () => void {
  panelsMounted++;
  notifyPanel();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    panelsMounted--;
    notifyPanel();
  };
}

// ---- The last count and whether it worked, for the homepage's "waiting on you" (src/shell/hand/):
// the badge alone can't tell "nothing waiting" from "the count failed".

export interface OpsCountState {
  status: "loading" | "ok" | "failed";
  /** The last good count, kept through a failure; null before the first one. */
  needsYou: number | null;
  /** The hub said its own data is old. */
  stale: boolean;
  /**
   * How many of `needsYou` are the hub's steering suggestions, from the same answer. Missing = not
   * known (an older hub, old data, or a number that can't be right), which is not the same as 0.
   */
  suggestions?: number;
}

const FIRST: OpsCountState = { status: "loading", needsYou: null, stale: false };
let countState = FIRST;
const countListeners = new Set<() => void>();

function setCountState(next: OpsCountState): void {
  countState = next;
  countListeners.forEach((l) => l());
}

export const opsCountState = (): OpsCountState => countState;

export function subscribeOpsCount(listener: () => void): () => void {
  countListeners.add(listener);
  return () => countListeners.delete(listener);
}

/** "Try again": count now instead of waiting for the next poll. */
export function requestOpsCount(): void {
  lastCountAt = Number.NEGATIVE_INFINITY;
  setCountState({ ...countState, status: "loading" });
  notifyPanel();
}

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** One answer's numbers as the state, so `needsYou` and `suggestions` never come from two answers. */
function counted(needsYou: number, stale: boolean, suggestions: unknown): OpsCountState {
  const known =
    !stale && typeof suggestions === "number" && Number.isInteger(suggestions) && suggestions >= 0;
  return { status: "ok", needsYou, stale, ...(known && suggestions <= needsYou && { suggestions }) };
}

/**
 * The Ops panel reports each `ops-hub:count`; a fresh count delays the next poll.
 * Something that is not a count hides the badge and reads as a failed count.
 */
export function reportOpsCount(
  needsYou: number,
  now: number = Date.now(),
  stale = false,
  suggestions?: unknown,
): void {
  lastCountAt = now;
  setTabBadge(OPS_TAB_ID, needsYou);
  setCountState(
    isCount(needsYou) ? counted(needsYou, stale, suggestions) : { ...countState, status: "failed" },
  );
}

// ---- The poller.

export interface OpsCountOptions {
  load?: () => Promise<unknown>;
  doc?: Document;
  now?: () => number;
  intervalMs?: number;
}

export function startOpsCount({
  load = loadOpsHub,
  doc = document,
  now = Date.now,
  intervalMs = OPS_COUNT_INTERVAL_MS,
}: OpsCountOptions = {}): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: AbortController | null = null;

  const active = () => !stopped && doc.visibilityState === "visible" && panelsMounted === 0;

  function clear() {
    clearTimeout(timer);
    timer = undefined;
  }

  function schedule() {
    clear();
    if (!active() || inFlight) return;
    const wait = Math.max(0, lastCountAt + intervalMs - now());
    timer = setTimeout(() => void poll(), wait);
  }

  async function poll() {
    timer = undefined;
    if (!active() || inFlight) return;
    lastCountAt = now();
    const abort = new AbortController();
    inFlight = abort;
    try {
      const fetchCount = fetchCountOf(await load());
      if (!fetchCount) throw new Error("the hub has no fetchCount");
      const { needsYou, stale, suggestions } = await fetchCount({
        apiBase: OPS_API_BASE,
        signal: abort.signal,
      });
      if (!isCount(needsYou)) throw new Error("the hub's count is not a number");
      // The mounted panel's own count wins over one that landed late.
      if (!stopped && panelsMounted === 0) {
        setTabBadge(OPS_TAB_ID, needsYou);
        setCountState(counted(needsYou, stale === true, suggestions));
      }
    } catch {
      // Keep the last badge, or none. The homepage says the count failed.
      if (!stopped && panelsMounted === 0) setCountState({ ...countState, status: "failed" });
    } finally {
      if (inFlight === abort) inFlight = null;
      schedule();
    }
  }

  const onChange = () => schedule();
  doc.addEventListener("visibilitychange", onChange);
  panelListeners.add(onChange);
  schedule();

  return () => {
    stopped = true;
    clear();
    inFlight?.abort();
    doc.removeEventListener("visibilitychange", onChange);
    panelListeners.delete(onChange);
  };
}

/** For tests. */
export function resetOpsCountState(): void {
  panelsMounted = 0;
  lastCountAt = Number.NEGATIVE_INFINITY;
  countState = FIRST;
}

const start: TabBackground = () => startOpsCount();
export default start;
