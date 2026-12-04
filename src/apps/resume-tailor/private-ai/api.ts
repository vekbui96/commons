/**
 * Calls to /api/apps/resume-tailor/ (private build only). Everything goes
 * through src/api/client.ts: reads with getJson, writes with sendJson (CSRF
 * token from /api/session).
 */
import { createContext, useContext } from "react";
import {
  API_BASE,
  ApiError,
  apiUrl,
  getJson,
  getResumeAiPrivacy,
  sendJson,
  setResumeAiPrivacy,
} from "@/api/client";
import type {
  AiStatus,
  AnswerInput,
  Counts,
  Diff,
  Fact,
  JobDetail,
  JobState,
  JobSummary,
  NewJob,
} from "./types";
import { LIMITS, legacyJob } from "./payload";

export const AI_PREFIX = "/api/apps/resume-tailor/";

type Method = "POST" | "PATCH" | "DELETE";

/**
 * True for the refusal an API from before structured sections gives a section
 * over its old 60-line limit (it ignores the other new fields). The new API's
 * limit is 200, so this can only mean the old one.
 */
export function isLegacyLineLimit(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.status === 413 &&
    err.code === "input_too_large" &&
    err.body.max === LIMITS.legacySectionLines &&
    /draft\.sections\[\d+\]\.lines$/.test(String(err.body.field ?? ""))
  );
}

export function makeApi(base: string | null) {
  const url = (path: string) => apiUrl(`${AI_PREFIX}${path}`, base);
  const get = <T>(path: string) => getJson<T>(url(path));
  const send = <T>(path: string, method: Method, body?: unknown) =>
    sendJson<T>(url(path), method, body, base);
  const job = (id: string) => `jobs/${encodeURIComponent(id)}`;
  const detail = (p: Promise<{ job: JobDetail }>) => p.then((r) => r.job);

  return {
    status: () => get<AiStatus>("status"),
    jobs: (query: { state?: JobState; archived?: boolean } = {}) => {
      const params = new URLSearchParams();
      if (query.state) params.set("state", query.state);
      if (query.archived) params.set("archived", "1");
      const qs = params.toString();
      return get<{ jobs: JobSummary[]; counts: Counts }>(`jobs${qs ? `?${qs}` : ""}`);
    },
    /** Sends structured jobs; an older API that refuses a long section gets them again in its shape. */
    createJobs: (jobs: NewJob[]) =>
      send<{ jobs: JobSummary[] }>("jobs", "POST", { jobs }).catch((err: unknown) => {
        if (!isLegacyLineLimit(err)) throw err;
        return send<{ jobs: JobSummary[] }>("jobs", "POST", { jobs: jobs.map(legacyJob) });
      }),
    job: (id: string) => detail(get(job(id))),
    patchJob: (id: string, patch: { company?: string; title?: string; maxRevisions?: number }) =>
      detail(send(job(id), "PATCH", patch)),
    deleteJob: (id: string) => send<object>(job(id), "DELETE"),
    answer: (id: string, answers: AnswerInput[], rewrite = false) =>
      detail(send(`${job(id)}/answers`, "POST", rewrite ? { answers, rewrite: true } : { answers })),
    rewriteNow: (id: string) => detail(send(`${job(id)}/rewrite-now`, "POST")),
    feedback: (id: string, text: string, sections: string[]) =>
      detail(send(`${job(id)}/feedback`, "POST", sections.length ? { text, sections } : { text })),
    redo: (id: string, text: string, sections: string[]) =>
      detail(
        send(
          `${job(id)}/redo`,
          "POST",
          text || sections.length
            ? { ...(text ? { text } : {}), ...(sections.length ? { sections } : {}) }
            : undefined,
        ),
      ),
    makeCurrent: (id: string, n: number) => detail(send(`${job(id)}/versions/${n}/current`, "POST")),
    diff: (id: string, from: number, to: number) =>
      get<{ diff: Diff }>(`${job(id)}/diff?from=${from}&to=${to}`).then((r) => r.diff),
    action: (id: string, name: "done" | "archive" | "cancel" | "retry") =>
      detail(send(`${job(id)}/${name}`, "POST")),
    facts: () => get<{ facts: Fact[] }>("facts").then((r) => r.facts),
    addFact: (fact: { topic: string; aliases: string[]; has: boolean; text: string }) =>
      send<{ fact: Fact }>("facts", "POST", fact).then((r) => r.fact),
    patchFact: (id: string, patch: { topic?: string; aliases?: string[]; has?: boolean; text?: string }) =>
      send<{ fact: Fact }>(`facts/${encodeURIComponent(id)}`, "PATCH", patch).then((r) => r.fact),
    deleteFact: (id: string) => send<object>(`facts/${encodeURIComponent(id)}`, "DELETE"),
    aiPrivacy: () => getResumeAiPrivacy(base),
    setAiPrivacy: (provider: string, allowed: boolean) => setResumeAiPrivacy(provider, allowed, base),
  };
}

export type AiApi = ReturnType<typeof makeApi>;

export const ApiContext = createContext<AiApi>(makeApi(API_BASE));

export function useAiApi(): AiApi {
  return useContext(ApiContext);
}

/** A short, plain message for a failed request (never the raw body). */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const b = err.body;
    switch (err.code) {
      case "revision_cap":
        return `This job has used ${String(b.revisions ?? "all")} of ${String(b.maxRevisions ?? "its")} revisions. Raise the limit to ask for more.`;
      case "invalid_state":
        return `That isn't possible while the job is ${String(b.state ?? "in its current state").replace(/_/g, " ")}.`;
      case "fact_conflict":
        return "You already have a saved fact for this topic or one of its aliases.";
      case "version_not_found":
        return "That version no longer exists.";
      case "input_too_large":
        return `Too long: ${String(b.field ?? "a field")} (max ${String(b.max ?? "?")}).`;
      case "bad_request":
        return `Something in the request wasn't accepted${b.field ? ` (${String(b.field)})` : ""}.`;
      case "not_found":
        return "Not found. It may have been deleted.";
      case "origin_not_allowed":
        return "This only works from the private site.";
      case "policy_not_installed":
        return "The switch isn't set up on the server yet. Run the runner install first.";
      case "policy_write_failed":
        return "The switch couldn't be saved on the server. Nothing changed.";
      case "provider_fixed":
        return "That provider has no switch.";
    }
    return `The request failed (${err.status}).`;
  }
  return "Couldn't reach the server. Try again in a moment.";
}
