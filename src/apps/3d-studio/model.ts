/** Pure logic for the 3D studio (tested in model.test.ts). */
import type {
  MeasureSource,
  MeasureUnit,
  Measurement,
  Param,
  ParamValue,
  ParamValues,
  Project,
  ProjectState,
  Spec,
  Status,
  StepKind,
  Version,
  VersionOrigin,
  WaitReason,
} from "./types";

/** Defaults until GET /projects or /status sends `limits`. */
export const DEFAULT_LIMITS = {
  uploads: 3,
  uploadBytes: 3 * 1024 * 1024,
  description: 4000,
  name: 120,
  note: 2000,
  presetName: 80,
  fixRounds: 2,
} as const;

export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** How long the sliders must rest before a re-render is asked for. */
export const RERENDER_DEBOUNCE_MS = 700;
/** The contract's polling interval. */
export const POLL_MS = 2000;

export const SOURCE_LABEL: Record<MeasureSource, string> = {
  "from-sketch": "From your sketch",
  estimated: "Estimated",
  missing: "Missing",
  "from-user": "You typed it",
};

export const UNIT_LABEL: Record<MeasureUnit, string> = { mm: "mm", cm: "cm", in: "in", deg: "°", count: "" };

export const STEP_LABEL: Record<StepKind, string> = {
  spec: "Reading the picture",
  cad: "Writing the model",
  render: "Rendering",
  review: "Checking the previews",
};

/** The steps of a new project, for the progress list. */
export const PIPELINE: StepKind[] = ["spec", "cad", "render", "review"];

const BUSY_STATES: ProjectState[] = ["reading", "modelling", "rendering", "reviewing"];

export function isWorking(state: ProjectState): boolean {
  return BUSY_STATES.includes(state);
}

export function stateLabel(project: Pick<Project, "state" | "step">): string {
  const { state, step } = project;
  switch (state) {
    case "draft":
      return "Draft";
    case "reading":
      return step && !step.startedAt ? "Queued: reading the picture" : "Reading the picture";
    case "spec_ready":
      return "Check the spec";
    case "modelling":
      if (step && step.round > 0) return `Fix round ${step.round}`;
      return step && !step.startedAt ? "Queued: writing the model" : "Writing the model";
    case "rendering":
      return "Rendering";
    case "reviewing":
      return "Checking the previews";
    case "ready":
      return "Ready";
    case "failed":
      return "Failed";
  }
}

export type Tone = "ok" | "warn" | "bad" | "muted" | "busy";

export function stateTone(state: ProjectState): Tone {
  if (state === "ready") return "ok";
  if (state === "spec_ready") return "warn";
  if (state === "failed") return "bad";
  if (state === "draft") return "muted";
  return "busy";
}

const WAIT_TEXT: Record<WaitReason, string> = {
  daily_cap: "Today's AI runs are used up; it carries on tomorrow.",
  budget_hold: "Paused: the AI plan budget is on hold.",
  runner_busy: "Waiting for another AI job to finish.",
  runner_unavailable: "The AI runner didn't pick it up; it tries again in a few minutes.",
  runner_not_installed: "The AI runner isn't set up on the server yet.",
  renderer_not_installed: "The renderer (OpenSCAD) isn't installed on the server yet.",
};

export function waitText(reason: WaitReason | null | undefined): string | null {
  return reason ? (WAIT_TEXT[reason] ?? "Waiting.") : null;
}

const ERROR_TEXT: Record<string, string> = {
  invalid_output: "The AI's answer didn't fit the expected shape.",
  script_forbidden: "The model script tried to use something that isn't allowed (like reading files).",
  openscad_error: "OpenSCAD couldn't run the model script.",
  empty_geometry: "The model script produced no shape.",
  timeout: "It took too long and was stopped.",
  output_too_large: "The model came out too large to save.",
  renderer_failed: "The renderer failed.",
  provider_off: "That AI provider is turned off.",
  provider_unavailable: "The AI provider didn't answer.",
  provider_not_allowed: "That AI provider isn't allowed for this step.",
  runner_failed: "The AI run failed.",
  runner_lost: "The AI run was lost (the server may have restarted).",
  cancelled: "You cancelled it.",
};

export function errorText(code: string | null | undefined): string {
  if (!code) return "Something went wrong.";
  return ERROR_TEXT[code] ?? `Something went wrong (${code}).`;
}

/** Which step a failed project failed in, from its error code (for the "… failed" heading). */
export function failedStep(project: Pick<Project, "error" | "spec" | "versions">): StepKind | null {
  const e = project.error;
  if (!e || e === "cancelled") return null;
  if (
    [
      "script_forbidden",
      "openscad_error",
      "empty_geometry",
      "output_too_large",
      "renderer_failed",
      "timeout",
    ].includes(e)
  )
    return "render";
  if (!project.spec) return "spec";
  return project.versions.length === 0 ? "cad" : null;
}

// ---------- spec ----------

export interface SpecCounts {
  missing: number;
  estimated: number;
  known: number;
}

/** A measurement with no value counts as missing whatever its tag says. */
export function effectiveSource(m: Measurement): MeasureSource {
  return m.value === null || !Number.isFinite(m.value) ? "missing" : m.source;
}

export function specCounts(spec: Pick<Spec, "measurements">): SpecCounts {
  const counts: SpecCounts = { missing: 0, estimated: 0, known: 0 };
  for (const m of spec.measurements) {
    const source = effectiveSource(m);
    if (source === "missing") counts.missing += 1;
    else if (source === "estimated") counts.estimated += 1;
    else counts.known += 1;
  }
  return counts;
}

/** Parses a typed number; null for blank, NaN for nonsense. Accepts a decimal comma. */
export function parseNumber(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  if (text === "") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : Number.NaN;
}

/**
 * Ve typed a value. An empty box is missing; a number is Ve's own (`from-user`),
 * except an unchanged value keeps its tag. Nonsense returns the row unchanged.
 */
export function editMeasurement(m: Measurement, raw: string): Measurement {
  const value = parseNumber(raw);
  if (value === null) return { ...m, value: null, source: "missing" };
  if (Number.isNaN(value)) return m;
  if (value === m.value) return m;
  return { ...m, value, source: "from-user" };
}

/** Ve says an estimate is right: it is now Ve's value. */
export function confirmMeasurement(m: Measurement): Measurement {
  return m.value === null ? m : { ...m, source: "from-user" };
}

export function measureKey(m: Measurement, i: number): string {
  return m.id ?? `new-${i}`;
}

// ---------- parameters ----------

export function paramLabel(p: Param): string {
  return p.label?.trim() || p.name.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function paramUnit(p: Param): string {
  return p.unit === "deg" ? "°" : (p.unit ?? "");
}

export function paramDefaults(params: Param[]): ParamValues {
  return Object.fromEntries(params.map((p) => [p.name, p.default]));
}

export function hasRange(p: Param): p is Param & { min: number; max: number } {
  return p.type === "number" && typeof p.min === "number" && typeof p.max === "number" && p.max > p.min;
}

/** Snaps a number to a parameter's range and step (when it has them). */
export function clampParam(p: Param, value: number): number {
  let n = value;
  if (typeof p.min === "number") n = Math.max(p.min, n);
  if (typeof p.max === "number") n = Math.min(p.max, n);
  if (typeof p.step === "number" && p.step > 0) {
    const from = p.min ?? 0;
    n = from + Math.round((n - from) / p.step) * p.step;
    const decimals = (String(p.step).split(".")[1] ?? "").length;
    n = Number(n.toFixed(decimals));
    if (typeof p.max === "number" && n > p.max) n -= p.step;
  }
  return n;
}

/** A slider step when the script gave none: about 100 steps across the range. */
export function sliderStep(p: Param): number {
  if (typeof p.step === "number" && p.step > 0) return p.step;
  if (!hasRange(p)) return 1;
  const span = p.max - p.min;
  return span >= 100 ? 1 : span >= 10 ? 0.1 : 0.01;
}

function fits(p: Param, v: ParamValue | undefined): v is ParamValue {
  if (v === undefined) return false;
  if (p.type === "number") return typeof v === "number" && Number.isFinite(v);
  if (p.type === "boolean") return typeof v === "boolean";
  if (p.type === "string") return typeof v === "string";
  return (p.options ?? []).some((o) => o.value === v);
}

/** A value for every parameter: the first source that fits, else the default. */
export function resolveValues(params: Param[], ...sources: ParamValues[]): ParamValues {
  const out: ParamValues = {};
  for (const p of params) {
    const hit = sources.map((s) => s[p.name]).find((v) => fits(p, v));
    out[p.name] = hit === undefined ? p.default : typeof hit === "number" ? clampParam(p, hit) : hit;
  }
  return out;
}

export function sameValues(a: ParamValues, b: ParamValues): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (a[k] !== b[k]) return false;
  return true;
}

export interface ParamChange {
  name: string;
  label: string;
  from: ParamValue | undefined;
  to: ParamValue | undefined;
  unit: string;
}

/** What differs between two versions' values (and parameters), in the newer one's order. */
export function diffVersions(
  a: Pick<Version, "params" | "values">,
  b: Pick<Version, "params" | "values">,
): ParamChange[] {
  const params = [...b.params, ...a.params.filter((p) => !b.params.some((q) => q.name === p.name))];
  const changes: ParamChange[] = [];
  for (const p of params) {
    const from = a.params.some((q) => q.name === p.name)
      ? (a.values[p.name] ?? a.params.find((q) => q.name === p.name)?.default)
      : undefined;
    const to = b.params.some((q) => q.name === p.name) ? (b.values[p.name] ?? p.default) : undefined;
    if (from === to) continue;
    changes.push({ name: p.name, label: paramLabel(p), from, to, unit: paramUnit(p) });
  }
  return changes;
}

export function formatValue(v: ParamValue | undefined, unit = ""): string {
  if (v === undefined) return "not in this version";
  if (typeof v === "boolean") return v ? "on" : "off";
  if (typeof v === "string") return v;
  return unit ? (unit === "°" ? `${v}°` : `${v} ${unit}`) : String(v);
}

export const ORIGIN_LABEL: Record<VersionOrigin, string> = {
  ai: "First model",
  fix: "Auto-fix",
  refine: "Your change",
  manual: "Hand-written",
};

// ---------- pictures ----------

/** Why a picture can't be added, or null when it can. */
export function pictureProblem(
  file: { type: string; size: number },
  count: number,
  limits: { uploads: number; uploadBytes: number } = DEFAULT_LIMITS,
): string | null {
  if (count >= limits.uploads) return `Up to ${limits.uploads} pictures.`;
  if (!(PICTURE_TYPES as readonly string[]).includes(file.type)) return "Use a JPEG, PNG or WebP picture.";
  if (file.size > limits.uploadBytes)
    return `That picture is over ${Math.round(limits.uploadBytes / (1024 * 1024))} MB.`;
  return null;
}

/** A short "2 min ago" time, for lists. */
export function ago(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function mm(n: number): string {
  return n >= 100 ? n.toFixed(0) : n.toFixed(1);
}

/** What isn't set up on the server yet, plainly (null when everything is). */
export function setupNote(status: Status | null): string | null {
  if (!status) return null;
  const missing = [
    !status.runner.installed && "the AI runner",
    !status.renderer.installed && "the renderer (OpenSCAD)",
  ].filter(Boolean);
  return missing.length
    ? `Not set up on the server yet: ${missing.join(" and ")}. Jobs will wait until it is.`
    : null;
}
