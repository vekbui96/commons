/**
 * A fake Commons API for the private screens' tests: answers /api/health,
 * /api/session and the resume-tailor routes from a handler table, and records
 * every request. Test-only (imported by *.test.tsx files, never by the app).
 */
import { vi } from "vitest";
import type { AiStatus, Fact, JobDetail, JobSummary, Question, Version } from "./types";

export interface Call {
  method: string;
  path: string;
  body: unknown;
  token: string | null;
}

type Reply = [number, unknown] | unknown;
export type Handler = (body: unknown, url: URL) => Reply;

export function mockApi(routes: Record<string, Handler>) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, window.location.href);
    const method = init?.method ?? "GET";
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    const path = url.pathname.replace(/^\/api\/apps\/resume-tailor\//, "");
    calls.push({ method, path, body, token: headers["X-Commons-Token"] ?? null });
    let status = 200;
    let json: unknown;
    if (url.pathname === "/api/health")
      json = { ok: true, service: "commons", db: "ok", schemaVersion: 1, apps: [] };
    else if (url.pathname === "/api/session") json = { ok: true, login: "owner", csrfToken: "tok-1" };
    else {
      const handler = routes[`${method} ${path}`] ?? routes[`${method} ${path}${url.search}`];
      if (!handler) {
        status = 404;
        json = { ok: false, error: "not_found" };
      } else {
        const reply = handler(body, url);
        if (Array.isArray(reply) && reply.length === 2 && typeof reply[0] === "number")
          [status, json] = reply;
        else json = reply;
      }
    }
    return new Response(JSON.stringify(json), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetch);
  const of = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path);
  return { calls, fetch, of };
}

export function status(over: Partial<AiStatus> = {}): AiStatus {
  return {
    ok: true,
    runner: { installed: true },
    budget: { verdict: "normal", reason: "plan budget normal" },
    model: "claude-opus-5-5",
    today: { runs: 3, cap: 10, resetsAt: "2026-12-03T08:00:00.000Z" },
    active: null,
    queued: 0,
    waitReason: null,
    counts: {},
    changeSeq: 1,
    ...over,
  };
}

export function summary(over: Partial<JobSummary> = {}): JobSummary {
  return {
    id: "j_aaaaaaaaaaaa",
    state: "ready",
    phase: null,
    company: "Example Widgets",
    title: "Backend Engineer",
    createdAt: "2026-12-02T10:00:00.000Z",
    updatedAt: "2026-12-02T11:00:00.000Z",
    enqueuedAt: "2026-12-02T10:00:00.000Z",
    queuePosition: null,
    waitReason: null,
    openQuestions: 0,
    questions: 0,
    currentVersion: null,
    versions: 0,
    revisions: 0,
    maxRevisions: 5,
    error: null,
    archivedAt: null,
    ...over,
  };
}

export function question(over: Partial<Question> = {}): Question {
  return {
    id: "q1",
    topic: "PostgreSQL",
    key: "postgresql",
    aliases: ["postgres"],
    prompt: "Have you used PostgreSQL?",
    why: "",
    origin: "keyword",
    status: "open",
    answer: null,
    proposedAnswer: null,
    factId: null,
    saved: false,
    ...over,
  };
}

export function version(n: number, over: Partial<Version> = {}): Version {
  return {
    n,
    kind: n === 1 ? "rewrite" : "revise",
    feedback: n === 1 ? null : { text: "Shorter summary", sections: ["summary"] },
    model: "claude-opus-5-5",
    runId: `r_${n}`,
    createdAt: "2026-12-02T12:00:00.000Z",
    result: {
      sections: [
        { id: "summary", heading: "Summary", lines: [`Engineer, version ${n}. <b>not bold</b>`] },
        { id: "skills", heading: "Skills", lines: ["TypeScript, Node.js"] },
      ],
      changes: [],
      keywordsUsed: [],
      gapsRefused: [{ requirement: "Kubernetes", reason: "not_in_resume" }],
      notes: [],
    },
    warnings: [{ kind: "unverified_year", value: "2019", sectionId: "summary", note: "only in the posting" }],
    factsUsed: [
      { factId: "f_1", questionId: "q1", topic: "PostgreSQL", has: true, text: "3 years", via: "context" },
    ],
    ...over,
  };
}

export function detail(over: Partial<JobDetail> = {}): JobDetail {
  const { questions: _q, versions: _v, ...base } = summary();
  return {
    ...base,
    questions: [],
    versions: [],
    input: {
      posting: "posting",
      resume: { text: "resume", roles: [] },
      keywords: { matched: [], missing: [] },
      coverage: {},
      draft: { sections: [] },
    },
    notes: [],
    pending: null,
    history: [],
    ...over,
  };
}

export function fact(over: Partial<Fact> = {}): Fact {
  return {
    id: "f_aaaaaaaaaaaa",
    topic: "PostgreSQL",
    key: "postgresql",
    aliases: ["postgres", "sql"],
    has: true,
    text: "3 years at Acme",
    sourceJobId: "j_aaaaaaaaaaaa",
    sourceDate: "2026-12-01T10:00:00.000Z",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...over,
  };
}
