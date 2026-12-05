import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/api/client";
import type { StudioApi } from "./api";
import { POLL_MS, isWorking } from "./model";
import type { Project, Version, VersionSummary } from "./types";

/** True while the API is working on the project (an AI step, or a render it listed). */
export function isBusy(p: Project): boolean {
  if (isWorking(p.state)) return true;
  return p.versions.some((v) => v.renderStatus === "queued" || v.renderStatus === "rendering");
}

export type Loaded =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "error"; message: string }
  | { state: "ok"; project: Project };

/** One project, polled every 2 s while busy. `replace` takes the project a write answered with. */
export function useProject(api: StudioApi, id: string, pollMs = POLL_MS) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const project = await api.get(id);
      if (mine === seq.current) setLoaded({ state: "ok", project });
    } catch (err) {
      if (mine !== seq.current) return;
      if (err instanceof ApiError && err.status === 404) setLoaded({ state: "missing" });
      else
        setLoaded((prev) =>
          // Keep showing the last good copy when one poll fails.
          prev.state === "ok" ? prev : { state: "error", message: "Couldn't load this project." },
        );
    }
  }, [api, id]);

  useEffect(() => {
    setLoaded({ state: "loading" });
    void load();
  }, [load]);

  const busy = loaded.state === "ok" && isBusy(loaded.project);
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "hidden") void load();
    }, pollMs);
    return () => clearInterval(timer);
  }, [busy, load, pollMs]);

  const replace = useCallback((project: Project) => {
    seq.current += 1;
    setLoaded({ state: "ok", project });
  }, []);

  return { loaded, reload: load, replace };
}

const versionKey = (v: VersionSummary) => `${v.id}:${v.renderStatus ?? ""}:${v.reviewVerdict ?? ""}`;

/**
 * The full versions behind a project's summaries, fetched once per change of a
 * summary's render or review status. `put` stores one a write answered with.
 */
export function useVersionDetails(api: StudioApi, versions: VersionSummary[]) {
  const [details, setDetails] = useState<Record<string, Version>>({});
  const fetched = useRef(new Map<string, string>());
  const keys = versions.map(versionKey).join("|");

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    for (const v of versions) {
      const key = versionKey(v);
      if (fetched.current.get(v.id) === key) continue;
      fetched.current.set(v.id, key);
      api.version(v.id).then(
        (full) => mounted.current && setDetails((d) => ({ ...d, [full.id]: full })),
        () => {
          // Try again on the next change.
          if (fetched.current.get(v.id) === key) fetched.current.delete(v.id);
        },
      );
    }
    // `keys` stands for `versions`' identity-relevant fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, keys]);

  const put = useCallback((v: Version) => setDetails((d) => ({ ...d, [v.id]: v })), []);
  return { details, put };
}
