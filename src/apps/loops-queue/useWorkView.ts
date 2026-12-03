import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE, getLoopsView } from "@/api/client";
import { parseView, pollInterval, type WorkView } from "./view";

/** Coming back to the tab refetches, but not more often than this. */
const MIN_GAP_MS = 5_000;

export interface WorkViewState {
  view: WorkView | null;
  /** The API answered that the hub hasn't written the view yet. */
  missing: boolean;
  /** The last fetch's error (kept alongside an older view if there is one). */
  error: unknown;
  loading: boolean;
  refresh: () => void;
}

/**
 * GET /api/apps/loops/view. Polls every 15 s while a loop or job is running and
 * every 60 s otherwise; nothing while the tab is hidden, and once straight away
 * when it comes back. A failed refresh (503 view_not_ready included) keeps the
 * last good view.
 */
export function useWorkView(base: string | null = API_BASE): WorkViewState {
  const [view, setView] = useState<WorkView | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const last = useRef(0);
  const live = useRef(true);

  const refresh = useCallback(() => {
    last.current = Date.now();
    setLoading(true);
    getLoopsView(base)
      .then((result) => (result.missing ? null : parseView(result.body)))
      .then(
        (value) => {
          if (!live.current) return;
          // Missing means the file is gone: an older view would mislead.
          setMissing(value === null);
          setView(value);
          setError(null);
        },
        (err: unknown) => live.current && setError(err),
      )
      .finally(() => live.current && setLoading(false));
  }, [base]);

  useEffect(() => {
    live.current = true;
    refresh();
    return () => {
      live.current = false;
    };
  }, [refresh]);

  // The next poll is scheduled from the current view, so the pace follows it.
  const interval = pollInterval(view);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== "hidden") refresh();
    }, interval);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current > MIN_GAP_MS) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [interval, refresh]);

  return { view, missing, error, loading, refresh };
}

/** The current time, ticking every `ms` so elapsed times and "ago" stay right. */
export function useNow(ms = 10_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}
