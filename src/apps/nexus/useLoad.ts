import { useCallback, useEffect, useState } from "react";

export type Load<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "error"; error: unknown };

/** Runs `fetcher` on mount and on `reload()`; a stale answer after unmount or a newer reload is dropped. */
export function useLoad<T>(fetcher: () => Promise<T>) {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setLoad((prev) => (prev.state === "ready" ? prev : { state: "loading" }));
    fetcher().then(
      (data) => live && setLoad({ state: "ready", data }),
      (error: unknown) => live && setLoad({ state: "error", error }),
    );
    return () => {
      live = false;
    };
  }, [fetcher, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { load, reload };
}
