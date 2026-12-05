/**
 * A fake `/api/apps/3d-studio/` for tests, stories and the mocked live check
 * (never imported by the app). It follows docs/api-contract.md (`3d-studio`)
 * and moves the pipeline one step per poll, so a flow can be clicked through.
 *
 * Synthetic data only (the repo is public): a made-up phone stand whose STL and
 * preview pictures are generated from its settings, so moving a slider
 * visibly changes the model.
 *
 * Only `import type` here: the Playwright check loads this file straight into
 * Node (type stripping), so it can have no runtime imports.
 */
import type {
  Measurement,
  Param,
  ParamValues,
  Preset,
  Project,
  Render,
  Review,
  Spec,
  StepKind,
  Version,
  VersionOrigin,
} from "./types";

export const FAKE_PREFIX = "/api/apps/3d-studio/";

// ---------- synthetic model ----------

export const SAMPLE_PARAMS: Param[] = [
  p("width", 80, { min: 50, max: 120, step: 1, unit: "mm", label: "Width", group: "Size" }),
  p("depth", 75, { min: 50, max: 110, step: 1, unit: "mm", label: "Depth", group: "Size" }),
  p("angle", 65, { min: 45, max: 80, step: 1, unit: "deg", label: "Lean angle", group: "Size" }),
  p("thickness", 4, { min: 2, max: 8, step: 0.5, unit: "mm", label: "Wall thickness", group: "Size" }),
  p("lip", 10, { min: 4, max: 20, step: 1, unit: "mm", label: "Front lip height", group: "Lip" }),
  { ...p("cable_slot", true, { label: "Cable slot in the lip", group: "Lip" }), type: "boolean" },
];

function p(name: string, def: number | boolean, over: Partial<Param>): Param {
  return {
    name,
    type: "number",
    default: def,
    min: null,
    max: null,
    step: null,
    unit: null,
    label: null,
    group: null,
    options: null,
    ...over,
  };
}

export function sampleSpec(over: Partial<Spec> = {}): Spec {
  const m = (
    id: string,
    label: string,
    value: number | null,
    source: Measurement["source"],
    extra: Partial<Measurement> = {},
  ): Measurement => ({
    id,
    label,
    value,
    unit: "mm",
    source,
    part: null,
    notes: "",
    ...extra,
  });
  return {
    summary: "A desk stand for a phone that leans back, with a slot for the charging cable.",
    parts: [
      { name: "Base plate", notes: "" },
      { name: "Back rest", notes: "leans back" },
      { name: "Front lip", notes: "" },
    ],
    features: [{ name: "Cable slot through the front lip", notes: "about a finger wide" }],
    measurements: [
      m("m1", "Base width", 80, "from-sketch", { part: "Base plate" }),
      m("m2", "Base depth", 75, "from-sketch", { part: "Base plate" }),
      m("m3", "Lean angle", 65, "estimated", {
        unit: "deg",
        part: "Back rest",
        notes: "Measured off the drawing.",
      }),
      m("m4", "Wall thickness", 4, "estimated"),
      m("m5", "Lip height", null, "missing", { part: "Front lip" }),
      m("m6", "Cable slot width", null, "missing", { part: "Front lip" }),
    ],
    questions: ["Should the back rest have a hole for a charging puck?"],
    confirmed: false,
    source: "ai",
    updatedAt: "2026-12-05T10:05:00.000Z",
    ...over,
  };
}

type V3 = [number, number, number];

/** Triangles of a parallelepiped o + i·u + j·v + k·w (right-handed u, v, w), outward winding. */
function box(o: V3, u: V3, v: V3, w: V3): V3[][] {
  const at = (i: number, j: number, k: number): V3 => [
    o[0] + i * u[0] + j * v[0] + k * w[0],
    o[1] + i * u[1] + j * v[1] + k * w[1],
    o[2] + i * u[2] + j * v[2] + k * w[2],
  ];
  const quads: V3[][] = [
    [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    [
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
      [1, 0, 1],
    ],
    [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    [
      [0, 1, 0],
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
    ],
    [
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
    ],
    [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  ];
  return quads.flatMap((q) => {
    const [a, b, c, d] = q.map(([i, j, k]) => at(i, j, k)) as [V3, V3, V3, V3];
    return [
      [a, b, c],
      [a, c, d],
    ];
  });
}

const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);

/** The sample stand as triangles, from its settings. */
export function standTriangles(values: ParamValues): V3[][] {
  const W = num(values.width, 80);
  const D = num(values.depth, 75);
  const a = (num(values.angle, 65) * Math.PI) / 180;
  const T = num(values.thickness, 4);
  const lip = num(values.lip, 10);
  const tris = [...box([0, 0, 0], [W, 0, 0], [0, D, 0], [0, 0, T])];
  if (values.cable_slot !== false) {
    const side = (W - 14) / 2;
    tris.push(...box([0, 0, T], [side, 0, 0], [0, T, 0], [0, 0, lip]));
    tris.push(...box([side + 14, 0, T], [side, 0, 0], [0, T, 0], [0, 0, lip]));
  } else tris.push(...box([0, 0, T], [W, 0, 0], [0, T, 0], [0, 0, lip]));
  const L = D * 1.1;
  tris.push(
    ...box(
      [0, D * 0.3, T],
      [W, 0, 0],
      [0, L * Math.cos(a), L * Math.sin(a)],
      [0, -T * Math.sin(a), T * Math.cos(a)],
    ),
  );
  return tris;
}

/** A binary STL of the sample stand. */
export function sampleStl(values: ParamValues = {}): ArrayBuffer {
  const tris = standTriangles(values);
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const view = new DataView(buf);
  view.setUint32(80, tris.length, true);
  let off = 84;
  for (const t of tris) {
    const [a, b, c] = t as [V3, V3, V3];
    const e1: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n: V3 = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    const len = Math.hypot(...n) || 1;
    for (const x of [...n.map((q) => q / len), ...a, ...b, ...c]) {
      view.setFloat32(off, x, true);
      off += 4;
    }
    off += 2;
  }
  return buf;
}

/** One preview picture as SVG text (a flat sketch of the stand from one side). */
export function samplePreviewSvg(view: string, values: ParamValues = {}): string {
  const W = num(values.width, 80);
  const D = num(values.depth, 75);
  const a = (num(values.angle, 65) * Math.PI) / 180;
  const T = num(values.thickness, 4);
  const lip = num(values.lip, 10);
  const L = D * 1.1;
  const H = L * Math.sin(a);
  const pts = (list: number[][]) => list.map((q) => q.map((x) => x.toFixed(1)).join(",")).join(" ");
  let shape: string;
  if (view === "side") {
    const x0 = 30 + D * 0.3;
    shape = `<polygon points="${pts([
      [30, 160],
      [30 + D, 160],
      [30 + D, 160 - T],
      [x0 + L * Math.cos(a), 160 - T - H],
      [x0 + L * Math.cos(a) - T * Math.sin(a), 160 - T - H - T * Math.cos(a)],
      [x0 - T * Math.sin(a), 160 - T],
      [30 + T, 160 - T],
      [30 + T, 160 - T - lip],
      [30, 160 - T - lip],
    ])}"/>`;
  } else if (view === "front") {
    shape = `<rect x="${100 - W / 2}" y="${160 - H}" width="${W}" height="${H}"/>`;
  } else if (view === "top") {
    shape = `<rect x="${100 - W / 2}" y="${95 - D / 2}" width="${W}" height="${D}"/>`;
  } else {
    shape = `<polygon points="${pts([
      [40, 160],
      [40 + W * 0.8, 160],
      [40 + W * 0.8 + D * 0.4, 140],
      [40 + D * 0.4, 140],
    ])}"/><polygon opacity="0.85" points="${pts([
      [48 + D * 0.12, 150],
      [48 + D * 0.12 + W * 0.8, 150],
      [48 + D * 0.12 + W * 0.8 + H * 0.3, 150 - H * 0.8],
      [48 + D * 0.12 + H * 0.3, 150 - H * 0.8],
    ])}"/>`;
  }
  // style-guard-allow: the fake preview's own pixels (named colours), not page styling.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 170" width="400" height="340"><rect width="200" height="170" fill="whitesmoke"/><g fill="steelblue" stroke="midnightblue" stroke-width="1">${shape}</g><text x="8" y="16" font-size="11" font-family="sans-serif" fill="dimgray">${view}</text></svg>`;
}

/** A sample "sketch" picture (SVG text) for uploads in the fake. */
export function sampleSketchSvg(): string {
  // style-guard-allow: a fake sketch's own pixels (named colours), not page styling.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150" width="400" height="300"><rect width="200" height="150" fill="ivory"/><g fill="none" stroke="darkslategray" stroke-width="2"><path d="M30 120 H160 M40 120 L110 40 M30 120 V105"/></g><text x="80" y="140" font-size="12" font-family="sans-serif" fill="darkslategray">80 mm</text><text x="115" y="60" font-size="12" font-family="sans-serif" fill="darkslategray">65°</text></svg>`;
}

// ---------- the fake server ----------

export interface FakeReply {
  status: number;
  /** JSON body, or raw text/bytes with `type`. */
  json?: unknown;
  body?: string | ArrayBuffer;
  type?: string;
}

export interface FakeOptions {
  /** Each new AI model gets one automatic fix round before it passes (default true). */
  fixRound?: boolean;
  /** Fail the next step of this kind (and clear it). */
  failNext?: StepKind | null;
  /** Polls a render stays queued, then rendering (default 1 each). */
  renderTicks?: number;
  now?: () => string;
}

interface Job {
  kind: StepKind;
  round: number;
  origin: VersionOrigin;
  parentId: string | null;
  note: string | null;
  ticks: number;
  versionId: string | null;
}

interface ProjectRow {
  project: Project;
  job: Job | null;
}

const hex = (n: number) => n.toString(16).padStart(16, "0");

export function createFakeStudio(opts: FakeOptions = {}) {
  const now = opts.now ?? (() => new Date().toISOString());
  const renderTicks = opts.renderTicks ?? 1;
  let fixRound = opts.fixRound ?? true;
  let failNext: StepKind | null = opts.failNext ?? null;
  let seq = 1;
  let paused = false;
  const id = (prefix: string) => `${prefix}_${hex(seq++)}`;
  const projects = new Map<string, ProjectRow>();
  const versions = new Map<string, Version>();
  const renders = new Map<string, Render & { ticks: number }>();
  const presetOwner = new Map<string, string>();

  const limits = {
    projects: 200,
    uploads: 3,
    uploadBytes: 3145728,
    uploadSide: 8192,
    description: 4000,
    name: 120,
    note: 2000,
    scriptChars: 100000,
    params: 60,
    versions: 100,
    presets: 30,
    presetName: 80,
    fixRounds: 2,
  };

  const files = (rid: string) => ({
    stl: `${FAKE_PREFIX}renders/${rid}/model.stl`,
    "3mf": `${FAKE_PREFIX}renders/${rid}/model.3mf`,
    previews: {
      iso: `${FAKE_PREFIX}renders/${rid}/preview/iso.png`,
      front: `${FAKE_PREFIX}renders/${rid}/preview/front.png`,
      side: `${FAKE_PREFIX}renders/${rid}/preview/side.png`,
      top: `${FAKE_PREFIX}renders/${rid}/preview/top.png`,
      sheet: `${FAKE_PREFIX}renders/${rid}/preview/sheet.png`,
    },
  });

  const fill = (v: Version, values: ParamValues): ParamValues => {
    const out: ParamValues = {};
    for (const q of v.params) out[q.name] = values[q.name] ?? q.default;
    return out;
  };

  function newRender(v: Version, values: ParamValues, ready = false): Render & { ticks: number } {
    const rid = id("str");
    const r: Render & { ticks: number } = {
      id: rid,
      versionId: v.id,
      status: ready ? "ready" : "queued",
      error: null,
      message: null,
      values: fill(v, values),
      queuePosition: ready ? null : 1,
      stats: null,
      files: null,
      createdAt: now(),
      finishedAt: null,
      ticks: 0,
    };
    if (ready) finishRender(r);
    renders.set(rid, r);
    return r;
  }

  function finishRender(r: Render & { ticks: number }) {
    const tris = standTriangles(r.values).length;
    const W = num(r.values.width, 80);
    const D = num(r.values.depth, 75);
    const a = (num(r.values.angle, 65) * Math.PI) / 180;
    const H = num(r.values.thickness, 4) + D * 1.1 * Math.sin(a);
    r.status = "ready";
    r.queuePosition = null;
    r.finishedAt = now();
    r.stats = { triangles: tris, bbox: { size: [W, D, H] } };
    r.files = files(r.id);
  }

  /** One poll's worth of progress on a render. */
  function tickRender(r: Render & { ticks: number }) {
    if (r.status === "ready" || r.status === "failed") return;
    r.ticks += 1;
    if (r.status === "queued" && r.ticks >= renderTicks) {
      r.status = "rendering";
      r.queuePosition = null;
      r.ticks = 0;
    } else if (r.status === "rendering" && r.ticks >= renderTicks) finishRender(r);
    const v = versions.get(r.versionId);
    if (v && v.render?.id === r.id) v.render = { ...r };
  }

  function summaries(project: Project) {
    project.versions = [...versions.values()]
      .filter((v) => v.projectId === project.id)
      .sort((a, b) => a.n - b.n)
      .map((v) => ({
        id: v.id,
        n: v.n,
        origin: v.origin,
        round: v.round,
        renderStatus: v.render?.status ?? null,
        reviewVerdict: v.review?.status ?? null,
        previewRenderId:
          v.render?.status === "ready"
            ? v.render.id
            : ([...renders.values()].reverse().find((r) => r.versionId === v.id && r.status === "ready")
                ?.id ?? null),
        createdAt: v.createdAt,
      }));
  }

  function makeVersion(project: Project, job: Job): Version {
    const n = [...versions.values()].filter((v) => v.projectId === project.id).length + 1;
    const vid = id("stv");
    const parent = job.parentId ? versions.get(job.parentId) : undefined;
    const v: Version = {
      id: vid,
      projectId: project.id,
      n,
      origin: job.origin,
      round: job.round,
      parentId: job.parentId,
      note: job.note,
      params: SAMPLE_PARAMS,
      values: parent
        ? { ...parent.values }
        : Object.fromEntries(SAMPLE_PARAMS.map((q) => [q.name, q.default])),
      render: null,
      review: null,
      model: "codex:sample",
      notes:
        job.origin === "fix"
          ? "Added the cable slot and raised the lip to 10 mm."
          : job.origin === "refine"
            ? `Changed as asked: ${job.note ?? ""}`.trim()
            : "Base, back rest and lip as one piece. Every size on the sketch is a setting.",
      createdAt: now(),
    };
    if (job.origin === "ai" && fixRound) v.values = { ...v.values, cable_slot: false, lip: 8 };
    if (job.origin === "fix") v.values = { ...v.values, cable_slot: true, lip: 10 };
    versions.set(vid, v);
    return v;
  }

  function fail(row: ProjectRow, code: string) {
    row.project.state = "failed";
    row.project.error = code;
    row.project.step = null;
    row.job = null;
  }

  function setStep(row: ProjectRow, started: boolean) {
    const job = row.job;
    row.project.step = job
      ? {
          kind: job.kind,
          round: job.round,
          queuedAt: now(),
          startedAt: started ? now() : null,
          waitReason: null,
        }
      : null;
  }

  /** One poll's worth of progress on a project's pipeline. */
  function tick(row: ProjectRow) {
    const { project, job } = row;
    for (const v of versions.values())
      if (v.projectId === project.id && v.render) {
        const r = renders.get(v.render.id);
        if (r && job?.kind !== "render") tickRender(r);
      }
    if (!job) return;
    job.ticks += 1;
    if (failNext === job.kind && job.ticks >= 2) {
      failNext = null;
      fail(row, job.kind === "render" ? "openscad_error" : "runner_failed");
      return;
    }
    if (job.ticks === 1) {
      setStep(row, true);
      return;
    }
    if (job.kind === "spec") {
      project.spec = sampleSpec({ updatedAt: now() });
      project.state = "spec_ready";
      row.job = null;
      project.step = null;
    } else if (job.kind === "cad") {
      const v = makeVersion(project, job);
      const r = newRender(v, v.values);
      v.render = { ...r };
      row.job = { ...job, kind: "render", ticks: 0, versionId: v.id };
      project.state = "rendering";
      setStep(row, false);
    } else if (job.kind === "render") {
      const v = versions.get(job.versionId ?? "");
      const r = v?.render ? renders.get(v.render.id) : undefined;
      if (!v || !r) return;
      finishRender(r);
      v.render = { ...r };
      v.review = { status: "pending", fixes: [], notes: "" };
      row.job = { ...job, kind: "review", ticks: 0 };
      project.state = "reviewing";
      setStep(row, false);
    } else {
      const v = versions.get(job.versionId ?? "");
      if (!v) return;
      const needsFix = fixRound && job.round === 0 && job.origin === "ai";
      const review: Review = needsFix
        ? {
            status: "fix",
            fixes: [
              {
                issue: "The cable slot from the sketch is missing.",
                fix: "Cut a 14 mm slot through the lip.",
              },
              { issue: "The lip is 8 mm; the sketch says 10.", fix: "Set lip to 10." },
            ],
            notes: "Close to the sketch; two things differ.",
          }
        : { status: "pass", fixes: [], notes: "Matches the sketch and the checklist." };
      v.review = review;
      if (needsFix) {
        row.job = {
          kind: "cad",
          round: 1,
          origin: "fix",
          parentId: v.id,
          note: "Fixes from the review",
          ticks: 0,
          versionId: null,
        };
        project.state = "modelling";
        setStep(row, false);
      } else {
        project.state = "ready";
        project.currentVersionId = v.id;
        row.job = null;
        project.step = null;
      }
    }
  }

  function addProject(over: Partial<Project> & { name: string }, job: Job | null = null): ProjectRow {
    const pid = id("stp");
    const project: Project = {
      id: pid,
      description: "",
      state: "draft",
      step: null,
      error: null,
      uploads: [],
      spec: null,
      currentVersionId: null,
      versions: [],
      presets: [],
      createdAt: now(),
      updatedAt: now(),
      ...over,
    };
    const row = { project, job };
    projects.set(pid, row);
    return row;
  }

  /** Runs a project's pipeline to the end (for seeding). */
  function settle(row: ProjectRow) {
    for (let i = 0; i < 40 && row.job; i++) tick(row);
  }

  const ok = (json: Record<string, unknown>, status = 200): FakeReply => ({
    status,
    json: { ok: true, ...json },
  });
  const err = (status: number, error: string, extra: Record<string, unknown> = {}): FakeReply => ({
    status,
    json: { ok: false, error, ...extra },
  });
  const out = (row: ProjectRow) => {
    summaries(row.project);
    return structuredClone(row.project);
  };
  const busyStates = ["reading", "modelling", "rendering", "reviewing"];

  function checkValues(v: Version, values: unknown): FakeReply | null {
    if (typeof values !== "object" || values === null) return err(400, "invalid_value", { field: "values" });
    for (const [k, val] of Object.entries(values)) {
      const q = v.params.find((x) => x.name === k);
      if (!q) return err(400, "unknown_param", { field: k });
      const okType =
        q.type === "number"
          ? typeof val === "number"
          : q.type === "boolean"
            ? typeof val === "boolean"
            : true;
      if (!okType) return err(400, "invalid_value", { field: k });
      if (typeof val === "number" && ((q.min !== null && val < q.min) || (q.max !== null && val > q.max)))
        return err(400, "invalid_value", { field: k });
    }
    return null;
  }

  function handle(method: string, rawPath: string, body?: unknown): FakeReply {
    const path = rawPath.split("?")[0]!.replace(FAKE_PREFIX, "").replace(/^\/+/, "");
    const parts = path.split("/");
    const [a, b, c, d] = parts;

    if (method === "GET" && path === "status")
      return ok({
        renderer: { installed: true, openscad: "2026.11.20", queued: 0, active: null },
        runner: { installed: true },
        ai: { queued: 0, active: null },
        today: { spec: 0, cad: 0, review: 0 },
        limits,
      });
    if (path === "projects" && method === "GET") {
      const list = [...projects.values()].map((row) => {
        summaries(row.project);
        const pr = row.project;
        const last = [...pr.versions].reverse().find((v) => v.previewRenderId);
        return {
          id: pr.id,
          name: pr.name,
          state: pr.state,
          error: pr.error,
          currentVersionId: pr.currentVersionId,
          versionCount: pr.versions.length,
          previewRenderId: last?.previewRenderId ?? null,
          createdAt: pr.createdAt,
          updatedAt: pr.updatedAt,
        };
      });
      return ok({ projects: list.sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)), limits });
    }
    if (path === "projects" && method === "POST") {
      const { name, description } = (body ?? {}) as { name?: unknown; description?: unknown };
      if (typeof name !== "string" || !name.trim()) return err(400, "invalid_input", { field: "name" });
      const row = addProject({ name, description: typeof description === "string" ? description : "" });
      return ok({ project: out(row) }, 201);
    }

    if (a === "projects" && b) {
      const row = projects.get(b);
      if (!row) return err(404, "not_found");
      const pr = row.project;
      const busy = busyStates.includes(pr.state);
      if (!c) {
        if (method === "GET") {
          if (!paused) tick(row);
          return ok({ project: out(row) });
        }
        if (method === "DELETE") {
          projects.delete(b);
          return ok({});
        }
        if (method === "PATCH") {
          Object.assign(pr, body as object);
          return ok({ project: out(row) });
        }
      }
      if (c === "uploads" && method === "POST" && !d) {
        if (pr.uploads.length >= limits.uploads) return err(409, "too_many_uploads");
        const upload = {
          id: id("stu"),
          mimeType: "image/png",
          bytes: 1234,
          width: 400,
          height: 300,
          sha256: "0",
          createdAt: now(),
        };
        pr.uploads.push(upload);
        return ok({ upload, project: out(row) }, 201);
      }
      if (c === "uploads" && d && method === "GET")
        return { status: 200, body: sampleSketchSvg(), type: "image/svg+xml" };
      if (c === "uploads" && d && method === "DELETE") {
        if (busy) return err(409, "busy");
        pr.uploads = pr.uploads.filter((u) => u.id !== d);
        return ok({ project: out(row) });
      }
      if (c === "read" && method === "POST") {
        if (busy) return err(409, "busy");
        if (!pr.description && pr.uploads.length === 0) return err(409, "nothing_to_read");
        row.job = {
          kind: "spec",
          round: 0,
          origin: "ai",
          parentId: null,
          note: null,
          ticks: 0,
          versionId: null,
        };
        pr.state = "reading";
        pr.error = null;
        setStep(row, false);
        return ok({ project: out(row) }, 202);
      }
      if (c === "spec" && method === "PUT") {
        if (busy) return err(409, "busy");
        pr.spec = normalize((body as { spec: Spec }).spec);
        pr.state = "spec_ready";
        return ok({ project: out(row) });
      }
      if (c === "generate" && method === "POST") {
        if (busy) return err(409, "busy");
        const given = (body as { spec?: Spec } | undefined)?.spec;
        if (given) pr.spec = normalize(given);
        const missing = pr.spec?.measurements.find((m) => m.value === null);
        if (missing) return err(409, "spec_incomplete", { field: `measurements.${missing.id ?? ""}` });
        if (pr.spec) pr.spec.confirmed = true;
        row.job = {
          kind: "cad",
          round: 0,
          origin: "ai",
          parentId: null,
          note: null,
          ticks: 0,
          versionId: null,
        };
        pr.state = "modelling";
        pr.error = null;
        setStep(row, false);
        return ok({ project: out(row) }, 202);
      }
      if (c === "refine" && method === "POST") {
        if (busy) return err(409, "busy");
        const { versionId, note } = body as { versionId: string; note: string };
        row.job = {
          kind: "cad",
          round: 0,
          origin: "refine",
          parentId: versionId,
          note,
          ticks: 0,
          versionId: null,
        };
        pr.state = "modelling";
        setStep(row, false);
        return ok({ project: out(row) }, 202);
      }
      if (c === "cancel" && method === "POST") {
        if (row.job && row.job.kind !== "render") fail(row, "cancelled");
        return ok({ project: out(row) });
      }
      if (c === "retry" && method === "POST") {
        if (pr.state !== "failed") return err(409, "not_failed");
        pr.error = null;
        if (!pr.spec) {
          row.job = {
            kind: "spec",
            round: 0,
            origin: "ai",
            parentId: null,
            note: null,
            ticks: 0,
            versionId: null,
          };
          pr.state = "reading";
        } else {
          row.job = {
            kind: "cad",
            round: 0,
            origin: "ai",
            parentId: null,
            note: null,
            ticks: 0,
            versionId: null,
          };
          pr.state = "modelling";
        }
        setStep(row, false);
        return ok({ project: out(row) }, 202);
      }
      if (c === "presets" && method === "POST") {
        const { name, values } = body as { name: string; values: ParamValues };
        const preset: Preset = { id: id("sts"), name, values, createdAt: now() };
        pr.presets.push(preset);
        presetOwner.set(preset.id, pr.id);
        return ok({ preset, project: out(row) }, 201);
      }
      return err(404, "not_found");
    }

    if (a === "presets" && b && method === "DELETE") {
      const row = projects.get(presetOwner.get(b) ?? "");
      if (!row) return err(404, "not_found");
      row.project.presets = row.project.presets.filter((q) => q.id !== b);
      return ok({ project: out(row) });
    }

    if (a === "versions" && b) {
      const v = versions.get(b);
      if (!v) return err(404, "not_found");
      if (!c && method === "GET") return ok({ version: structuredClone(v) });
      if (c === "render" && method === "POST") {
        const values = (body as { values?: unknown } | undefined)?.values;
        const bad = checkValues(v, values);
        if (bad) return bad;
        const filled = fill(v, values as ParamValues);
        const cached = [...renders.values()].find(
          (r) =>
            r.versionId === v.id &&
            r.status === "ready" &&
            JSON.stringify(r.values) === JSON.stringify(filled),
        );
        const r = cached ?? newRender(v, filled);
        v.values = filled;
        v.render = { ...r };
        const { ticks: _ticks, ...render } = r;
        return ok({ version: structuredClone(v), render }, cached ? 200 : 202);
      }
      if (c === "current" && method === "POST") {
        const row = projects.get(v.projectId);
        if (!row) return err(404, "not_found");
        row.project.currentVersionId = v.id;
        return ok({ project: out(row) });
      }
    }

    if (a === "renders" && b) {
      const r = renders.get(b);
      if (!r) return err(404, "not_found");
      if (!c && method === "GET") {
        tickRender(r);
        const { ticks: _ticks, ...render } = r;
        return ok({ render });
      }
      if (r.status !== "ready") return err(409, "not_ready");
      if (c === "model.stl") return { status: 200, body: sampleStl(r.values), type: "model/stl" };
      if (c === "model.3mf") return { status: 200, body: "fake 3mf", type: "model/3mf" };
      if (c === "preview" && d) {
        const view = d.replace(/\.png$/, "");
        return { status: 200, body: samplePreviewSvg(view, r.values), type: "image/svg+xml" };
      }
    }
    return err(404, "not_found");
  }

  function normalize(spec: Spec): Spec {
    let n = 1;
    return {
      ...spec,
      confirmed: false,
      updatedAt: now(),
      measurements: spec.measurements.map((m) => ({
        ...m,
        id: m.id ?? `mx${n++}`,
        source: m.value === null ? "missing" : m.source === "missing" ? "from-user" : m.source,
      })),
    };
  }

  /** The sample projects: one finished (with a fix round), one modelling, one to check, one failed. */
  function seed() {
    const stand = addProject({
      name: "Phone stand",
      description: "A desk stand for a phone, leaning back about 65°, with a slot for the charging cable.",
      uploads: [
        { id: id("stu"), mimeType: "image/png", bytes: 1234, width: 400, height: 300, createdAt: now() },
      ],
      spec: { ...sampleSpec(), confirmed: true },
      state: "modelling",
    });
    stand.project.spec!.measurements = stand.project.spec!.measurements.map((m) =>
      m.value === null ? { ...m, value: m.id === "m5" ? 10 : 14, source: "from-user" } : m,
    );
    stand.job = {
      kind: "cad",
      round: 0,
      origin: "ai",
      parentId: null,
      note: null,
      ticks: 0,
      versionId: null,
    };
    settle(stand);
    stand.project.presets.push({
      id: id("sts"),
      name: "Tablet",
      values: { width: 120, depth: 100, angle: 70, thickness: 5, lip: 14, cable_slot: true },
      createdAt: now(),
    });
    presetOwner.set(stand.project.presets[0]!.id, stand.project.id);

    const clip = addProject({
      name: "Cable clip",
      description: "A clip for three 5 mm cables on a desk edge.",
      state: "modelling",
      spec: sampleSpec(),
    });
    clip.job = { kind: "cad", round: 0, origin: "ai", parentId: null, note: null, ticks: 1, versionId: null };
    setStep(clip, true);

    addProject({
      name: "Drawer knob",
      description: "A round knob, 30 mm across, M4 screw.",
      state: "spec_ready",
      spec: sampleSpec(),
    });
    addProject({
      name: "Shelf bracket",
      description: "An L bracket for a 20 mm shelf.",
      state: "failed",
      error: "openscad_error",
      spec: sampleSpec(),
    });
  }

  return {
    handle,
    seed,
    projects,
    versions,
    renders,
    setFixRound: (on: boolean) => {
      fixRound = on;
    },
    /** Stop (or restart) the pipeline moving on polls. */
    pause: (on: boolean) => {
      paused = on;
    },
    failNextStep: (kind: StepKind) => {
      failNext = kind;
    },
  };
}

export type FakeStudio = ReturnType<typeof createFakeStudio>;

/**
 * A `fetch` that answers /api/health, /api/session and the fake studio (tests
 * and stories). `delayMs` slows every answer, to see loading states.
 */
export function fakeFetch(fake: FakeStudio, { delayMs = 0 } = {}): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, "http://localhost/");
    const method = (init?.method ?? "GET").toUpperCase();
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    if (url.pathname === "/api/health")
      return json(200, { ok: true, service: "commons", db: "ok", schemaVersion: 1, apps: ["3d-studio"] });
    if (url.pathname === "/api/session")
      return json(200, { ok: true, login: "owner@example.com", csrfToken: "tok" });
    if (!url.pathname.startsWith(FAKE_PREFIX)) return json(404, { ok: false, error: "not_found" });
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : init?.body;
    const reply = fake.handle(method, url.pathname, body);
    if (reply.json !== undefined) return json(reply.status, reply.json);
    return new Response(reply.body ?? null, {
      status: reply.status,
      headers: { "Content-Type": reply.type ?? "application/octet-stream" },
    });
  };
}
