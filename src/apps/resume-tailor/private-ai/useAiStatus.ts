import { useCallback, useEffect, useRef, useState } from "react";
import type { AiApi } from "./api";
import { isBusy } from "./labels";
import type { AiStatus } from "./types";

export const FAST_POLL_MS = 3000;
export const SLOW_POLL_MS = 30000;

/** 3 s while anything is queued or running, 30 s otherwise (and after a failed request). */
export function pollDelay(status: AiStatus | null): number {
  return isBusy(status) ? FAST_POLL_MS : SLOW_POLL_MS;
}

export interface AiStatusState {
  status: AiStatus | null;
  /** The last /status request failed (offline, or the API doesn't have these routes yet). */
  failed: boolean;
  /** Ask again now (after an action), then keep the usual cadence. */
  refresh: () => void;
}

/** Polls GET /status. `status.changeSeq` tells views when to refetch. */
export function useAiStatus(api: AiApi): AiStatusState {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef(true);
  const tick = useRef<() => void>(() => {});

  tick.current = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    let next: AiStatus | null = null;
    Promise.resolve()
      .then(() => api.status())
      .then(
        (s) => {
          next = s;
          if (!live.current) return;
          setStatus(s);
          setFailed(false);
        },
        () => {
          if (live.current) setFailed(true);
        },
      )
      .finally(() => {
        if (!live.current) return;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => tick.current(), pollDelay(next));
      });
  };

  useEffect(() => {
    live.current = true;
    tick.current();
    return () => {
      live.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [api]);

  const refresh = useCallback(() => tick.current(), []);
  return { status, failed, refresh };
}
