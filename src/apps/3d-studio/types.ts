/**
 * The 3D studio's wire shapes, as in docs/api-contract.md (`3d-studio`).
 * Fields the UI doesn't use are left out.
 */

export type ProjectState =
  "draft" | "reading" | "spec_ready" | "modelling" | "rendering" | "reviewing" | "ready" | "failed";

export type StepKind = "spec" | "cad" | "render" | "review";

export type WaitReason =
  | "daily_cap"
  | "budget_hold"
  | "runner_busy"
  | "runner_unavailable"
  | "runner_not_installed"
  | "renderer_not_installed";

export interface StepInfo {
  kind: StepKind;
  round: number;
  queuedAt: string;
  startedAt: string | null;
  waitReason: WaitReason | null;
}

export interface Upload {
  id: string;
  mimeType: string;
  bytes: number;
  width: number;
  height: number;
  createdAt: string;
}

/** Where a measurement came from. */
export type MeasureSource = "from-sketch" | "estimated" | "missing" | "from-user";
export type MeasureUnit = "mm" | "cm" | "in" | "deg" | "count";

export interface Measurement {
  /** Server-assigned (m1, m2, …); new rows may omit it. */
  id?: string;
  label: string;
  value: number | null;
  unit: MeasureUnit;
  source: MeasureSource;
  part: string | null;
  notes: string;
}

export interface SpecItem {
  name: string;
  notes: string;
}

export interface Spec {
  summary: string;
  parts: SpecItem[];
  features: SpecItem[];
  measurements: Measurement[];
  questions: string[];
  confirmed: boolean;
  source: "ai" | "user";
  updatedAt: string;
}

export type VersionOrigin = "ai" | "fix" | "refine" | "manual";
export type RenderStatus = "queued" | "rendering" | "ready" | "failed";

export interface VersionSummary {
  id: string;
  n: number;
  origin: VersionOrigin;
  round: number;
  renderStatus: RenderStatus | null;
  reviewVerdict: ReviewStatus | null;
  previewRenderId: string | null;
  createdAt: string;
}

export interface Preset {
  id: string;
  name: string;
  values: ParamValues;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  state: ProjectState;
  step: StepInfo | null;
  error: string | null;
  uploads: Upload[];
  spec: Spec | null;
  currentVersionId: string | null;
  versions: VersionSummary[];
  presets: Preset[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  state: ProjectState;
  error: string | null;
  currentVersionId: string | null;
  versionCount: number;
  previewRenderId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ParamValue = number | boolean | string;
export type ParamValues = Record<string, ParamValue>;

export interface Param {
  name: string;
  type: "number" | "boolean" | "string" | "choice";
  default: ParamValue;
  min: number | null;
  max: number | null;
  step: number | null;
  unit: "mm" | "cm" | "in" | "deg" | null;
  label: string | null;
  group: string | null;
  options: { value: number | string; label: string }[] | null;
}

export type ReviewStatus = "pending" | "pass" | "fix" | "skipped" | "failed";

export interface Review {
  status: ReviewStatus;
  fixes: { issue: string; fix: string }[];
  notes: string;
}

export type PreviewView = "iso" | "front" | "side" | "top" | "sheet";

export interface Render {
  id: string;
  versionId: string;
  status: RenderStatus;
  error: string | null;
  message: string | null;
  values: ParamValues;
  queuePosition: number | null;
  stats: {
    triangles: number;
    bbox: { size: [number, number, number] };
  } | null;
  files: { stl: string; "3mf": string; previews: Record<PreviewView, string> } | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface Version {
  id: string;
  projectId: string;
  n: number;
  origin: VersionOrigin;
  round: number;
  parentId: string | null;
  note: string | null;
  params: Param[];
  values: ParamValues;
  render: Render | null;
  review: Review | null;
  model: string | null;
  notes: string;
  createdAt: string;
}

export interface Limits {
  projects: number;
  uploads: number;
  uploadBytes: number;
  uploadSide: number;
  description: number;
  name: number;
  note: number;
  presets: number;
  presetName: number;
  fixRounds: number;
}

export interface Status {
  renderer: { installed: boolean; queued: number; active: string | null };
  runner: { installed: boolean };
  ai: { queued: number; active: { projectId: string; kind: StepKind; since: string } | null };
  limits: Limits;
}
