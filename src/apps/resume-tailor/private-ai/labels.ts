/** Fixed wording for the AI rewrite screens, and version export. Pure. */
import { toMarkdown } from "../draft";
import type {
  AiStatus,
  GapReason,
  JobError,
  JobState,
  JobSummary,
  Phase,
  Section,
  Version,
  WaitReason,
} from "./types";

export const TITLE = "Rewrite with AI";

export const STATE_LABELS: Record<JobState, string> = {
  queued: "Queued",
  analysing: "Analysing",
  needs_answers: "Needs answers",
  rewriting: "Rewriting",
  ready: "Ready",
  done: "Done",
  archived: "Archived",
  failed: "Failed",
  cancelled: "Cancelled",
};

/** The order chips appear in. */
export const STATE_ORDER: JobState[] = [
  "needs_answers",
  "queued",
  "analysing",
  "rewriting",
  "ready",
  "done",
  "failed",
  "cancelled",
  "archived",
];

export const PHASE_LABELS: Record<Phase, string> = {
  analyse: "analyse",
  rewrite: "rewrite",
  revise: "revise",
  redo: "redo",
};

export const WAIT_LABELS: Record<WaitReason, string> = {
  runner_not_installed: "Runner not installed",
  budget_hold: "Budget hold",
  daily_cap: "Daily cap reached",
  runner_unavailable: "Runner unavailable, retrying in a few minutes",
};

export function waitText(reason: WaitReason | null): string {
  return reason ? WAIT_LABELS[reason] : "Waiting its turn";
}

export const ERROR_LABELS: Record<JobError, string> = {
  timeout: "The run took too long (over 3 minutes).",
  max_turns: "The run hit its turn limit.",
  invalid_output: "The run's answer wasn't in the expected shape.",
  invalid_job: "The job's input wasn't usable.",
  claude_not_logged_in: "Claude isn't logged in on the server.",
  runner_misconfigured: "The runner is misconfigured.",
  runner_failed: "The runner failed.",
  provider_not_allowed:
    "Every AI provider this step can use is switched off for private data. Check AI privacy under My context.",
  provider_off: "The AI providers this step can use are turned off on the server.",
  provider_unavailable:
    "The AI provider for this step isn't available right now (not set up, not signed in, unreachable or out of allowance).",
};

export function errorText(error: string | null): string {
  if (!error) return "The run failed.";
  return ERROR_LABELS[error as JobError] ?? `The run failed (${error}).`;
}

export const GAP_LABELS: Record<GapReason, string> = {
  not_in_resume: "Not in your resume",
  unconfirmed: "Not confirmed",
  skipped: "Skipped",
  declined: "You said no",
  would_need_invention: "Would need made-up detail",
  feedback_unconfirmed: "From feedback, not confirmed",
};

export function gapText(reason: string): string {
  return GAP_LABELS[reason as GapReason] ?? reason.replace(/_/g, " ");
}

export const WARNING_LABELS: Record<string, string> = {
  unverified_year: "Year not found in your resume or answers",
  unverified_number: "Number not found in your resume or answers",
  unverified_email: "Email not found in your resume",
  unverified_url: "Link not found in your resume",
  unverified_phone: "Phone number not found in your resume",
  role_changed: "A role's title or dates changed",
  entry_changed: "An entry's heading, dates or groups changed",
  entry_unknown: "An entry that isn't in your resume",
};

/** "heading: Engineer; dates: Mar 2021 – Present; group: Infra" -> plain words. */
export function warningNote(kind: string, note: string): string {
  if (kind !== "entry_changed") return note;
  return note
    .split(/;\s*/)
    .map((part) => {
      const m = /^(heading|dates|group):\s*(.*)$/.exec(part.trim());
      if (!m) return part.trim();
      const [, what, value] = m;
      if (what === "heading") return `heading lost "${value}"`;
      if (what === "dates") return value === "none" ? "dates added" : `dates were "${value}"`;
      return `group "${value}" isn't in your resume`;
    })
    .join("; ");
}

export function warningText(kind: string): string {
  return WARNING_LABELS[kind] ?? kind.replace(/_/g, " ");
}

export const KIND_LABELS: Record<Version["kind"], string> = {
  rewrite: "Rewrite",
  revise: "Revision",
  redo: "Redo",
};

/** "Backend Engineer at Example Widgets", or a fallback. */
export function jobName(job: Pick<JobSummary, "company" | "title">): string {
  if (job.title && job.company) return `${job.title} at ${job.company}`;
  return job.title || job.company || "Untitled job";
}

/** The Questions badge: open questions (newer APIs), else jobs waiting for answers. */
export function openQuestionCount(status: AiStatus | null): number {
  if (!status) return 0;
  return typeof status.openQuestions === "number" ? status.openQuestions : (status.counts.needs_answers ?? 0);
}

/** Where a job is right now, in one line. */
export function jobProgress(job: JobSummary): string {
  switch (job.state) {
    case "queued":
      return `${job.queuePosition ? `#${job.queuePosition} in queue, ` : ""}${job.phase ? `${PHASE_LABELS[job.phase]} next. ` : ""}${waitText(job.waitReason)}`;
    case "analysing":
    case "rewriting":
      return `Running: ${job.phase ? PHASE_LABELS[job.phase] : job.state}`;
    case "needs_answers":
      return `${job.openQuestions} open question${job.openQuestions === 1 ? "" : "s"}`;
    case "ready":
    case "done":
      return `${job.versions === 1 ? "1 version" : `${job.versions} versions`}`;
    case "failed":
      return errorText(job.error);
    default:
      return STATE_LABELS[job.state];
  }
}

export const ACTIVE_STATES: JobState[] = ["queued", "analysing", "rewriting"];

/** Whether anything is queued or running (poll fast). */
export function isBusy(status: AiStatus | null): boolean {
  if (!status) return false;
  return status.active !== null || status.queued > 0;
}

/** Actions allowed per state (docs/api-contract.md, "Actions by state"). */
export const CAN = {
  answer: (s: JobState) => s === "needs_answers" || s === "ready" || s === "done",
  rewriteNow: (s: JobState) => s === "needs_answers",
  feedback: (s: JobState) => s === "ready" || s === "done",
  done: (s: JobState) => s === "ready",
  archive: (s: JobState) => ["ready", "done", "needs_answers", "failed", "cancelled"].includes(s),
  cancel: (s: JobState) => ["queued", "analysing", "rewriting", "needs_answers"].includes(s),
  retry: (s: JobState) => s === "failed",
};

/** A version's sections as plain text. */
export function versionText(sections: Section[]): string {
  return sections
    .map((s) => [s.heading, ...s.lines].filter((l) => l !== "").join("\n"))
    .filter(Boolean)
    .join("\n\n");
}

/** The same as Markdown (the public draft's converter). */
export function versionMarkdown(sections: Section[]): string {
  return toMarkdown(versionText(sections));
}

export function fileBase(job: Pick<JobSummary, "company" | "title">, n: number): string {
  const slug = jobName(job)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `${slug || "resume"}-v${n}`;
}

export function when(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
