/** Wire shapes of /api/apps/plans/ (docs/api-contract.md, `plans`). Read-only. */

export const STATUSES = ["idea", "approved", "in-progress", "done", "parked"] as const;
export type Status = (typeof STATUSES)[number];

export interface PlanSummary {
  slug: string;
  path: string;
  kind: "folder" | "file";
  title: string;
  date: string | null;
  status: Status | null;
  phase: string | null;
  updated: string | null;
  openQuestions: number;
  docs: number;
}

export interface DocRef {
  path: string;
  title: string;
}

export type StatusCounts = Record<Status | "none", number>;

export interface PlansList {
  plans: PlanSummary[];
  statuses: StatusCounts;
}

export interface PlanDetail {
  plan: PlanSummary;
  markdown: string;
  docs: DocRef[];
}

export interface DocDetail {
  path: string;
  title: string;
  markdown: string;
  frontmatter: Record<string, string | number | boolean>;
}

export const NODE_KINDS = [
  "person",
  "site",
  "service",
  "app",
  "ai",
  "loop",
  "hub",
  "vm",
  "task",
  "backup",
  "repo",
  "external",
] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export interface MapGroup {
  id: string;
  label: string;
  summary: string | null;
}

export interface MapNode {
  id: string;
  label: string;
  kind: NodeKind;
  group: string | null;
  summary: string | null;
  code: string | null;
  deploy: string | null;
  plan: string | null;
}

export interface MapEdge {
  from: string;
  to: string;
  label: string | null;
}

export interface MapFlow {
  id: string;
  label: string;
  summary: string | null;
  steps: MapEdge[];
}

export interface SystemMap {
  schema: number;
  updated: string | null;
  groups: MapGroup[];
  nodes: MapNode[];
  edges: MapEdge[];
  flows: MapFlow[];
}
