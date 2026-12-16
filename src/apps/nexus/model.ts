/** Pure logic for the Nexus page: wording, banners and times (tested in model.test.ts). */
import { ApiError } from "@/api/client";
import type { NexusHealth, TaskStatus } from "./types";

export type Tone = "info" | "ok" | "warn" | "danger";

export interface Banner {
  tone: Tone;
  title: string;
  text: string;
}

/** The API answered 404 for the app itself: this commons-api build has no `nexus` app yet. */
export function isNotDeployed(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
}

export const NOT_DEPLOYED: Banner = {
  tone: "info",
  title: "The Nexus API isn't deployed yet",
  text: "The Commons API on the server doesn't have the Nexus app yet. This page fills in once it's deployed.",
};

/** The banner for the app's health, or null when it is fine. */
export function healthBanner(h: NexusHealth): Banner | null {
  const detail = h.detail ? ` (${h.detail})` : "";
  switch (h.status) {
    case "ok":
      return null;
    case "disabled":
      return {
        tone: "info",
        title: "Nexus is disabled",
        text: "The server has no device key or gateway key yet, so devices can't sign in and new ones can't be made. Run the Nexus setup step on the server.",
      };
    case "misconfigured":
      return {
        tone: "danger",
        title: "Nexus is set up wrong",
        text: `Check the server's Nexus keys${detail}.`,
      };
    case "starting":
      return { tone: "info", title: "Nexus is starting", text: `It should be ready in a moment${detail}.` };
    case "down":
      return { tone: "danger", title: "Nexus is down", text: `Something on the server is failing${detail}.` };
    default:
      return { tone: "warn", title: "Nexus needs a look", text: `Something isn't right${detail}.` };
  }
}

/** A visible sentence for any failed call. */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case "not_configured":
        return "The server has no device key yet, so it can't make device secrets. Run the Nexus setup step first.";
      case "no_devices":
        return "There's no active device to send it to.";
      case "task_running":
        return "The runner has already started this task, so it can't be cancelled.";
      case "task_finished":
        return "This task has already finished.";
      case "device_revoked":
        return "That device is revoked.";
      case "invalid_field":
        return `That value wasn't accepted${typeof err.body.field === "string" ? ` (${err.body.field})` : ""}.`;
      case "not_found":
        return err.status === 404 ? "It's gone already, or the Nexus API isn't deployed." : "Not found.";
      case "origin_not_allowed":
        return "The server refused this page's address. Open Commons from its private address.";
      case "csrf_token_invalid":
        return "The session expired. Reload the page and try again.";
      default:
        return `The server answered ${err.status}${err.code ? ` (${err.code})` : ""}.`;
    }
  }
  return "The server didn't answer. Check the connection and try again.";
}

/** "just now", "5 min ago", "3 h ago", "2 d ago"; "never" for null. */
export function ago(at: string | number | null, now: number = Date.now()): string {
  if (at === null) return "never";
  const t = typeof at === "number" ? at : Date.parse(at);
  if (Number.isNaN(t)) return "unknown";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

/** A local date and time for a title attribute or a log line. */
export function stamp(at: string | number): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? String(at) : d.toLocaleString();
}

export const TASK_LABEL: Record<TaskStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting: "Waiting",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

export function taskTone(s: TaskStatus): "ok" | "warn" | "danger" | "neutral" {
  if (s === "done") return "ok";
  if (s === "failed") return "danger";
  if (s === "waiting") return "warn";
  return "neutral";
}

/** Queued and waiting tasks can be cancelled; a running one belongs to the runner. */
export const canCancel = (s: TaskStatus) => s === "queued" || s === "waiting";

/** What the device side runs with a new secret. PLACEHOLDER: the firmware command isn't final. */
export function provisionCommand(id: string, secret: string): string {
  return `provision ${id} ${secret}`;
}
