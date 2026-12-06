/**
 * Calls to /api/apps/plans/ (private build only, read-only), all through
 * src/api/client.ts. Contract: docs/api-contract.md (`plans`).
 */
import { apiUrl, getJson } from "@/api/client";
import type { DocDetail, PlanDetail, PlansList, SystemMap } from "./types";

/** Written out in full so check-dist can find it in the private build. */
export const PREFIX = "/api/apps/plans/";

export function makeApi(base: string | null) {
  const get = <T>(path: string) => getJson<T>(apiUrl(`${PREFIX}${path}`, base));
  return {
    plans: () => get<PlansList>("plans"),
    plan: (slug: string) => get<PlanDetail>(`plans/${encodeURIComponent(slug)}`),
    doc: (path: string) => get<DocDetail>(`doc?path=${encodeURIComponent(path)}`),
    map: () => get<{ map: SystemMap }>("map").then((r) => r.map),
  };
}

export type PlansApi = ReturnType<typeof makeApi>;
