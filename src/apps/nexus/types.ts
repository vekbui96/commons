/** The `nexus` owner routes' shapes (docs/api-contract.md, "nexus"). */

export type Priority = "low" | "normal" | "high";
export const PRIORITIES: readonly Priority[] = ["low", "normal", "high"];

export type TaskStatus = "queued" | "running" | "waiting" | "done" | "failed" | "cancelled";
export const TASK_STATUSES: readonly TaskStatus[] = [
  "queued",
  "running",
  "waiting",
  "done",
  "failed",
  "cancelled",
];

export interface Device {
  id: string;
  name: string;
  character: string;
  createdAt: string;
  revokedAt: string | null;
  lastSeenAt: string | null;
}

export interface Character {
  id: string;
  name: string;
  persona: string;
  voice: string;
}

export interface Prefs {
  notifyMinPriority: Priority;
  healthAlerts: boolean;
  maxSentences: number;
}

export interface Note {
  id: string;
  device: string | null;
  text: string;
  tags: string[];
  at: string;
}

export interface Task {
  id: string;
  device: string | null;
  kind: "ask" | "request";
  text: string;
  status: TaskStatus;
  detail: string | null;
  result: string | null;
  answer: string | null;
  runId: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

export interface Fact {
  id: number;
  text: string;
  device: string | null;
  at: string;
}

export interface Turn {
  turn: string;
  device: string;
  user: string;
  assistant: string;
  emotion: string | null;
  at: string;
}

export interface LogEntry {
  device: string;
  level: "warn" | "error";
  msg: string;
  ctx: Record<string, unknown> | null;
  /** ms since the epoch (named `at`), or an ISO string. */
  at: number | string;
}

export type HealthStatus = "ok" | "starting" | "degraded" | "down" | "misconfigured" | "disabled";

/** GET /health (the owner may read it). Only the fields the page uses. */
export interface NexusHealth {
  ok: boolean;
  status: HealthStatus;
  alert: boolean;
  detail: string | null;
  since: string | null;
  devices?: { total: number; active: number };
  outbox?: { pending: number };
}

export interface CreatedDevice {
  device: Device;
  secret: string;
}

export interface TestNotification {
  device?: string;
  title?: string;
  body?: string;
  priority?: Priority;
}
