import { setTabBadge } from "../tabBadges";
import type { TabBackground } from "@/tabs/types";
import { CONSULTING_API_BASE, CONSULTING_TAB_ID } from "./config";
import { loadConsultingDesk, type DeskCount } from "./module";

/**
 * The Consulting chip badge while the tab is NOT open (private build only).
 * docs/consulting-desk-contract.md, "Badge without mounting":
 *
 * - `fetchCount` at most every 5 minutes, only while the page is visible.
 * - While the panel has the desk mounted, its `consulting-desk:count` events
 *   win and this poll stands down.
 * - A failed count keeps the last badge and logs a warning (message only).
 */

export const CONSULTING_COUNT_INTERVAL_MS = 5 * 60_000;

type FetchCount = (opts: { apiBase?: string; signal?: AbortSignal }) => Promise<DeskCount>;

function fetchCountOf(mod: unknown): FetchCount | null {
  const f = (mod as { fetchCount?: unknown } | null)?.fetchCount;
  return typeof f === "function" ? (f as FetchCount) : null;
}

let panelsMounted = 0;
let lastCountAt = Number.NEGATIVE_INFINITY;
const panelListeners = new Set<() => void>();

function notifyPanel(): void {
  panelListeners.forEach((l) => l());
}

/** The panel calls this when the desk is mounted; call the result when it goes. */
export function consultingPanelMounted(): () => void {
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

/** The panel reports each `consulting-desk:count`; a fresh count delays the next poll. */
export function reportConsultingCount(count: number, now: number = Date.now()): void {
  lastCountAt = now;
  setTabBadge(CONSULTING_TAB_ID, count);
}

export interface ConsultingCountOptions {
  load?: () => Promise<unknown>;
  doc?: Document;
  now?: () => number;
  intervalMs?: number;
  warn?: (message: string) => void;
}

export function startConsultingCount({
  load = loadConsultingDesk,
  doc = document,
  now = Date.now,
  intervalMs = CONSULTING_COUNT_INTERVAL_MS,
  warn = (message) => console.warn(message),
}: ConsultingCountOptions = {}): () => void {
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
      if (!fetchCount) throw new Error("the desk has no fetchCount");
      const { count } = await fetchCount({ apiBase: CONSULTING_API_BASE, signal: abort.signal });
      if (!stopped && panelsMounted === 0) setTabBadge(CONSULTING_TAB_ID, count);
    } catch (err) {
      if (!abort.signal.aborted) {
        warn(`consulting: couldn't read the badge: ${err instanceof Error ? err.message : String(err)}`);
      }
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
export function resetConsultingCountState(): void {
  panelsMounted = 0;
  lastCountAt = Number.NEGATIVE_INFINITY;
}

const start: TabBackground = () => startConsultingCount();
export default start;
