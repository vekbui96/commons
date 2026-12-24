import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { appApiUrl, getJson, getLoopsView } from "@/api/client";
import { opsCountState, requestOpsCount, subscribeOpsCount } from "../ops/background";
import {
  readLoops,
  readPlans,
  type LoopsToday,
  type PlansToday,
  type Source,
  type TodaySources,
} from "./today";

/** While the page is visible. The hub rewrites its view at least every few minutes. */
export const TODAY_POLL_MS = 60_000;
/** A source that hasn't answered by now counts as not answering (it may still land later). */
export const TODAY_LATE_MS = 10_000;

export type Load<T> = () => Promise<{ data: T; stale: boolean }>;

const loadLoops: Load<LoopsToday> = async () => {
  const result = await getLoopsView();
  if (result.missing) throw new Error("the hub hasn't written its work view yet");
  return readLoops(result.body);
};
const loadPlans: Load<PlansToday> = async () =>
  readPlans(await getJson<unknown>(appApiUrl("plans", "plans")));

/** Polls one source while the page is visible. A failure keeps the last good answer and says so. */
export function useSource<T>(load: Load<T>): [Source<T>, () => void] {
  const [source, setSource] = useState<Source<T>>({ status: "loading", data: null });
  const asked = useRef(0);

  const refresh = useCallback(() => {
    const id = ++asked.current;
    const late = setTimeout(() => {
      if (id === asked.current) setSource((s) => ({ ...s, status: "failed" }));
    }, TODAY_LATE_MS);
    load()
      .then(
        ({ data, stale }) => id === asked.current && setSource({ status: "ok", data, stale }),
        (err: unknown) => {
          if (id !== asked.current) return;
          console.warn("today:", err instanceof Error ? err.message : String(err));
          setSource((s) => ({ ...s, status: "failed" }));
        },
      )
      .finally(() => clearTimeout(late));
  }, [load]);

  useEffect(() => {
    const counter = asked;
    refresh();
    const visible = () => document.visibilityState !== "hidden";
    const timer = setInterval(() => visible() && refresh(), TODAY_POLL_MS);
    const onChange = () => visible() && refresh();
    document.addEventListener("visibilitychange", onChange);
    return () => {
      counter.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onChange);
    };
  }, [refresh]);

  return [source, refresh];
}

export interface TodayState {
  sources: TodaySources;
  retry: () => void;
}

/** The three sources behind "waiting on you". Ops' count comes from the badge poller, so it is asked once. */
export function useToday(): TodayState {
  const ops = useSyncExternalStore(subscribeOpsCount, opsCountState, opsCountState);
  const [loops, refreshLoops] = useSource(loadLoops);
  const [plans, refreshPlans] = useSource(loadPlans);

  // The poller has no timeout of its own, and may never have started.
  const [opsLate, setOpsLate] = useState(false);
  useEffect(() => {
    setOpsLate(false);
    if (ops.status !== "loading") return;
    const timer = setTimeout(() => setOpsLate(true), TODAY_LATE_MS);
    return () => clearTimeout(timer);
  }, [ops]);

  const retry = useCallback(() => {
    requestOpsCount();
    refreshLoops();
    refreshPlans();
  }, [refreshLoops, refreshPlans]);

  return {
    sources: { ops: opsLate && ops.status === "loading" ? { ...ops, status: "failed" } : ops, loops, plans },
    retry,
  };
}
