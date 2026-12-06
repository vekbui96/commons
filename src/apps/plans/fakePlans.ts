/**
 * The plans contract (docs/api-contract.md, `plans`) as an in-memory fake, for
 * tests, stories and the mocked browser check. Every plan and the map here are
 * MADE UP (the repo is public; the real plans and map stay on server-pc).
 * `import type` only, so Node can load this file as-is.
 */
import type { DocRef, PlanSummary, StatusCounts, SystemMap } from "./types";

export const FAKE_PREFIX = "/api/apps/plans/";

interface FakePlan {
  summary: PlanSummary;
  markdown: string;
  docs: { ref: DocRef; markdown: string }[];
}

const fence = "```";

const GARDEN = `# Garden watering helper - 2026-12-01

A small sample plan: water the (imaginary) garden on a schedule.

## Ve's decisions (2026-12-01)
- Start with **one** zone; more later.
- Use the existing timer, not a new board.

| Part | Holds | Owner |
| --- | --- | ---: |
| Schedule | times per zone | sample |
| Log | when it ran<br>and how long | sample |

## How it fits

${fence}mermaid
flowchart LR
  S[Schedule] --> V[Valve]
  V --> L[(Log)]
${fence}

See the [sensor notes](sensors.md), the [earlier idea](../2026-11-20-rain-barrel/README.md) and the [map section](#how-it-fits).
A link to [somewhere outside](https://example.com) and a raw tag <b>stays text</b>.

${fence}ts
const zones = ["front", "back"];
${fence}

## Open questions
1. How many zones at first?
2. Does the log need a **chart**?
3. Water on rainy days?

## Later
- [ ] A second zone
- [x] Pick the valve
`;

const SENSORS = `# Sensor notes

Moisture sensors are optional in phase 1. Back to the [plan](README.md).
`;

const BARREL = `---
title: Rain barrel
status: idea
---
# Rain barrel

An older sample idea with no decisions yet.
`;

function plan(p: Partial<PlanSummary> & { slug: string; title: string }): PlanSummary {
  return {
    path: `${p.slug}/README.md`,
    kind: "folder",
    date: /^\d{4}-\d{2}-\d{2}/.exec(p.slug)?.[0] ?? null,
    status: null,
    phase: null,
    updated: null,
    openQuestions: 0,
    docs: 0,
    ...p,
  };
}

export function samplePlans(): FakePlan[] {
  return [
    {
      summary: plan({
        slug: "2026-12-01-garden-watering",
        title: "Garden watering helper",
        status: "approved",
        phase: "1",
        updated: "2026-12-03",
        openQuestions: 3,
        docs: 1,
      }),
      markdown: GARDEN,
      docs: [
        {
          ref: { path: "2026-12-01-garden-watering/sensors.md", title: "Sensor notes" },
          markdown: SENSORS,
        },
      ],
    },
    {
      summary: plan({
        slug: "2026-11-28-bike-log",
        title: "Bike ride log",
        status: "in-progress",
        phase: "2",
      }),
      markdown: "# Bike ride log\n\nA sample plan in progress.\n",
      docs: [],
    },
    {
      summary: plan({ slug: "2026-11-24-recipe-box", title: "Recipe box", status: "done" }),
      markdown: "# Recipe box\n\nDone. Nothing left.\n",
      docs: [],
    },
    {
      summary: plan({ slug: "2026-11-20-rain-barrel", title: "Rain barrel", status: "idea" }),
      markdown: BARREL.replace(/^---[\s\S]*?---\n/, ""),
      docs: [],
    },
    {
      summary: plan({ slug: "2026-11-15-board-games", title: "Board game shelf", status: "parked" }),
      markdown: "# Board game shelf\n\nParked until spring.\n",
      docs: [],
    },
    {
      summary: plan({
        slug: "reading-list",
        path: "reading-list.md",
        kind: "file",
        title: "Reading list (no frontmatter)",
      }),
      markdown: "# Reading list (no frontmatter)\n\nA top-level file plan without a status.\n",
      docs: [],
    },
  ];
}

/** A made-up system map: generic parts, nothing from the real setup. */
export function sampleMap(): SystemMap {
  const node = (
    id: string,
    label: string,
    kind: SystemMap["nodes"][number]["kind"],
    group: string | null,
    extra: Partial<SystemMap["nodes"][number]> = {},
  ) => ({
    id,
    label,
    kind,
    group,
    summary: `${label}: a sample part.`,
    code: null,
    deploy: null,
    plan: null,
    ...extra,
  });
  return {
    schema: 1,
    updated: "2026-12-05",
    groups: [
      { id: "people", label: "People", summary: "Who uses it." },
      { id: "web", label: "Web", summary: "What runs in the browser." },
      { id: "server", label: "Home server", summary: "Services on a sample box." },
      { id: "cloud", label: "Elsewhere", summary: null },
    ],
    nodes: [
      node("owner", "Owner", "person", "people"),
      node("phone", "Phone", "external", "people"),
      node("web-app", "Web app", "site", "web", {
        code: "projects/web-app (sample/web-app)",
        deploy: "push main → static hosting",
        plan: "2026-12-01-garden-watering",
      }),
      node("garden", "Garden app", "app", "web", { plan: "2026-12-01-garden-watering" }),
      node("api", "API", "service", "server", { code: "projects/api", deploy: "npm run deploy" }),
      node("db", "Database", "backup", "server"),
      node("worker", "Worker", "task", "server"),
      node("vm", "Container VM", "vm", "server"),
      node("helper", "AI helper", "ai", "cloud"),
      node("repo", "Code repo", "repo", "cloud"),
      node("loop", "Improvement loop", "loop", null),
    ],
    edges: [
      { from: "owner", to: "web-app", label: "uses" },
      { from: "phone", to: "web-app", label: "opens" },
      { from: "web-app", to: "api", label: "/api" },
      { from: "garden", to: "api", label: "/api/apps/garden" },
      { from: "api", to: "db", label: "reads and writes" },
      { from: "api", to: "worker", label: "queues jobs" },
      { from: "worker", to: "helper", label: "asks" },
      { from: "loop", to: "repo", label: "opens PRs" },
      { from: "repo", to: "web-app", label: "deploys" },
    ],
    flows: [
      {
        id: "water-now",
        label: "Water now",
        summary: "The owner taps Water now; the API queues a job; the worker runs it and logs it.",
        steps: [
          { from: "owner", to: "garden", label: "taps Water now" },
          { from: "garden", to: "api", label: "POST" },
          { from: "api", to: "worker", label: "queue" },
          { from: "worker", to: "db", label: "log the run" },
        ],
      },
      {
        id: "change-ships",
        label: "A change ships",
        summary: "The loop opens a PR; it merges and deploys.",
        steps: [
          { from: "loop", to: "repo", label: "PR" },
          { from: "repo", to: "web-app", label: "deploy" },
        ],
      },
    ],
  };
}

export interface FakeOptions {
  plans?: "ok" | "not_ready";
  map?: "ok" | "not_ready" | "invalid";
}

export function createFakePlans(options: FakeOptions = {}) {
  const plans = samplePlans();
  const map = sampleMap();
  const reply = (status: number, json: unknown) => ({ status, json });
  const err = (status: number, error: string, extra: Record<string, unknown> = {}) =>
    reply(status, { ok: false, error, ...extra });

  function statuses(): StatusCounts {
    const out: StatusCounts = { idea: 0, approved: 0, "in-progress": 0, done: 0, parked: 0, none: 0 };
    for (const p of plans) out[p.summary.status ?? "none"]++;
    return out;
  }

  function handle(method: string, pathname: string, search: URLSearchParams) {
    if (method !== "GET") return err(405, "read_only");
    const rest = pathname.slice(FAKE_PREFIX.length);
    if (rest === "map") {
      if (options.map === "not_ready") return err(503, "map_not_ready");
      if (options.map === "invalid") return err(502, "map_invalid", { detail: "edge 3: unknown node 'x'" });
      return reply(200, { ok: true, map });
    }
    if (options.plans === "not_ready") return err(503, "plans_not_ready");
    if (rest === "plans") {
      const status = search.get("status");
      const list = plans.map((p) => p.summary).filter((p) => !status || p.status === status);
      return reply(200, { ok: true, plans: list, statuses: statuses() });
    }
    if (rest.startsWith("plans/")) {
      const slug = decodeURIComponent(rest.slice("plans/".length));
      const p = plans.find((x) => x.summary.slug === slug);
      if (!p) return err(404, "not_found");
      return reply(200, { ok: true, plan: p.summary, markdown: p.markdown, docs: p.docs.map((d) => d.ref) });
    }
    if (rest === "doc") {
      const path = search.get("path") ?? "";
      if (path === "huge/README.md") return err(413, "file_too_large");
      for (const p of plans) {
        if (p.summary.path === path)
          return reply(200, {
            ok: true,
            path,
            title: p.summary.title,
            markdown: p.markdown,
            frontmatter: {},
          });
        const d = p.docs.find((x) => x.ref.path === path);
        if (d)
          return reply(200, { ok: true, path, title: d.ref.title, markdown: d.markdown, frontmatter: {} });
      }
      return err(404, "not_found");
    }
    return err(404, "not_found");
  }

  return { plans, map, handle };
}

export type FakePlans = ReturnType<typeof createFakePlans>;

/** A fetch that answers /api/health, /api/session and the plans routes from the fake. */
export function fakeFetch(fake: FakePlans): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, "http://localhost/");
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    if (url.pathname === "/api/health")
      return json(200, { ok: true, service: "commons", db: "ok", schemaVersion: 1, apps: ["plans"] });
    if (!url.pathname.startsWith(FAKE_PREFIX)) return json(404, { ok: false, error: "not_found" });
    const r = fake.handle((init?.method ?? "GET").toUpperCase(), url.pathname, url.searchParams);
    return json(r.status, r.json);
  };
}
