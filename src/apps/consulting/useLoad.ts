import { useCallback, useEffect, useRef, useState } from "react";

export type Load<T> =
  | { state: "loading"; data: null; error: null }
  | { state: "ready"; data: T; error: null }
  | { state: "error"; data: T | null; error: unknown };

/**
 * Loads `fetcher()` on mount and whenever `key` changes; `reload()` fetches again
 * and keeps the last data on screen meanwhile. The latest request wins.
 */
export function useLoad<T>(fetcher: () => Promise<T>, key: string) {
  const [load, setLoad] = useState<Load<T>>({ state: "loading", data: null, error: null });
  const latest = useRef(0);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;

  const run = useCallback(() => {
    const n = ++latest.current;
    return fetchRef.current().then(
      (data) => {
        if (n === latest.current) setLoad({ state: "ready", data, error: null });
      },
      (error: unknown) => {
        if (n === latest.current) setLoad((prev) => ({ state: "error", data: prev.data, error }));
      },
    );
  }, []);

  useEffect(() => {
    setLoad({ state: "loading", data: null, error: null });
    void run();
    return () => {
      // A counter, not a DOM node: bumping it makes any answer still in flight stale.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      latest.current++;
    };
  }, [key, run]);

  return { ...load, reload: run, set: (data: T) => setLoad({ state: "ready", data, error: null }) };
}
