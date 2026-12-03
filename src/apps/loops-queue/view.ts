/**
 * The work view (schema 1): types, a forgiving parser and the pure helpers the
 * screen uses. Contract: plans/2026-12-02-server-architecture/work-view-contract.md
 * (the ops hub writes it, commons-api serves it at GET /api/apps/loops/view).
 *
 * The parser checks the top level strictly (schema 1, generatedAt) and drops or
 * defaults anything malformed below it, so one odd job never blanks the page.
 */
import { ApiError } from "@/api/client";

export type Verdict = "normal" | "no-opus" | "hold" | "unknown";
export type QueueMode = "off" | "shadow" | "live";
export type JobStatus = "queued" | "leased" | "running" | "done" | "failed" | "dead" | "parked";
export type LoopState = "idle" | "running" | "disabled";
export type StepState = "done" | "active" | "todo" | "skipped" | "failed";
/** The known outcomes, plus `killed` ("killed at step <X>", the hub watchdog) and `other` (any other free text). */
export type Outcome = "deployed" | "failed" | "rolled-back" | "skipped" | "proposed" | "killed" | "other";
/** Who approved a build: Ve's own label, the ops hub after its 24 h window, or a standing rule. */
export type Approval = "ve" | "auto" | "via-policy" | "via-spec" | "via-request";

export interface Job {
  id: string;
  kind: string;
  repo: string;
  issue: number | null;
  title: string;
  url: string | null;
  priority: number;
  status: JobStatus;
  attempts: number;
  reason: string;
  createdAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  notBefore: string | null;
  wouldStart: boolean;
}

export interface Step {
  name: string;
  state: StepState;
  at: string | null;
}

export interface CurrentRun {
  runId: string;
  mode: string;
  issue: number | null;
  title: string;
  url: string | null;
  step: string;
  steps: Step[];
  startedAt: string | null;
  approval: Approval | null;
}

export interface Alert {
  level: "warn" | "bad";
  text: string;
  url: string | null;
}

export interface Loop {
  name: string;
  repo: string;
  task: string;
  state: LoopState;
  needsVe: boolean;
  current: CurrentRun | null;
  lastRun: { runId: string; result: string; endedAt: string | null; costUsd: number | null } | null;
  proposals: { awaitingReview: number; cap: number; approvedBuildable: number; failed: number } | null;
  alerts: Alert[];
}

export interface RecentRun {
  loop: string;
  runId: string;
  issue: number | null;
  title: string;
  url: string | null;
  outcome: Outcome;
  /** The producer's outcome text as sent ("killed at step ci"). */
  outcomeText: string;
  approval: Approval | null;
  startedAt: string | null;
  endedAt: string | null;
  durationSec: number | null;
  costUsd: number | null;
  model: string;
}

export interface FeedEvent {
  ts: string;
  source: string;
  type: string;
  repo: string;
  issue: number | null;
  detail: string;
}

export type InboxKind = "failed" | "review" | "input" | "deploy-uncertain";
export type InboxAction =
  "retry" | "close" | "approve" | "approve-note" | "answer" | "continue" | "rollback" | "hold";

export interface InboxOption {
  action: InboxAction;
  label: string;
  needsText: boolean;
}

/** One thing waiting on Ve (contract: "Inbox"). */
export interface InboxItem {
  id: string;
  kind: InboxKind;
  loop: string;
  repo: string;
  issue: number | null;
  title: string;
  url: string | null;
  question: string;
  since: string | null;
  /** "nothing", "this loop's deploys", or whatever the hub wrote. */
  blocking: string;
  options: InboxOption[];
  /** When the ops hub approves it on its own unless Ve holds it (countdown items only). */
  autoApproveAt: string | null;
}

export interface WorkView {
  schema: 1;
  generatedAt: string;
  budget: { verdict: Verdict; detail: string };
  queue: { mode: QueueMode; jobs: Job[] };
  loops: Loop[];
  recent: RecentRun[];
  events: FeedEvent[];
  /** Waiting on Ve; empty when the hub sent none (older hubs too). */
  inbox: InboxItem[];
  /** Added by the API: generatedAt is more than 10 minutes old. */
  stale: boolean;
}

export class ViewFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ViewFormatError";
  }
}

// ---------- small readers ----------

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}
function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}
function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}
function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}
function list(v: unknown): Obj[] {
  return Array.isArray(v) ? v.filter(isObj) : [];
}

/** Links are shown only when they are https (the view links to GitHub). */
export function safeUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    return new URL(v).protocol === "https:" ? v : null;
  } catch {
    return null;
  }
}

const JOB_STATUSES = ["queued", "leased", "running", "done", "failed", "dead", "parked"] as const;
const STEP_STATES = ["done", "active", "todo", "skipped", "failed"] as const;
const OUTCOMES = ["deployed", "failed", "rolled-back", "skipped", "proposed"] as const;
const APPROVALS = ["ve", "auto", "via-policy", "via-spec", "via-request"] as const;

function approvalOf(v: unknown): Approval | null {
  return typeof v === "string" && (APPROVALS as readonly string[]).includes(v) ? (v as Approval) : null;
}

/** Known words map to themselves; "killed at step X" is a failure; other free text shows as sent. */
export function outcomeOf(v: unknown): Outcome {
  const text = str(v).trim();
  if ((OUTCOMES as readonly string[]).includes(text)) return text as Outcome;
  if (/^killed\b/i.test(text)) return "killed";
  return text ? "other" : "skipped";
}

function parseJob(j: Obj, i: number): Job {
  return {
    id: str(j.id, `job-${i}`),
    kind: str(j.kind, "job"),
    repo: str(j.repo),
    issue: numOrNull(j.issue),
    title: str(j.title, "Untitled job"),
    url: safeUrl(j.url),
    priority: num(j.priority),
    status: oneOf(j.status, JOB_STATUSES, "queued"),
    attempts: num(j.attempts),
    reason: str(j.reason),
    createdAt: strOrNull(j.createdAt),
    startedAt: strOrNull(j.startedAt),
    endedAt: strOrNull(j.endedAt),
    notBefore: strOrNull(j.notBefore),
    wouldStart: j.wouldStart === true,
  };
}

function parseCurrent(c: unknown): CurrentRun | null {
  if (!isObj(c)) return null;
  return {
    runId: str(c.runId),
    mode: str(c.mode, "FULL"),
    issue: numOrNull(c.issue),
    title: str(c.title),
    url: safeUrl(c.url),
    step: str(c.step),
    steps: list(c.steps).map((s) => ({
      name: str(s.name, "Step"),
      state: oneOf(s.state, STEP_STATES, "todo"),
      at: strOrNull(s.at),
    })),
    startedAt: strOrNull(c.startedAt),
    approval: approvalOf(c.approval),
  };
}

function parseLoop(l: Obj): Loop {
  const last = isObj(l.lastRun) ? l.lastRun : null;
  const p = isObj(l.proposals) ? l.proposals : null;
  return {
    name: str(l.name, "loop"),
    repo: str(l.repo),
    task: str(l.task),
    state: oneOf(l.state, ["idle", "running", "disabled"] as const, "idle"),
    needsVe: l.needsVe === true,
    current: parseCurrent(l.current),
    lastRun: last
      ? {
          runId: str(last.runId),
          result: str(last.result),
          endedAt: strOrNull(last.endedAt),
          costUsd: numOrNull(last.costUsd),
        }
      : null,
    proposals: p
      ? {
          awaitingReview: num(p.awaitingReview),
          cap: num(p.cap),
          approvedBuildable: num(p.approvedBuildable),
          failed: num(p.failed),
        }
      : null,
    alerts: list(l.alerts)
      .filter((a) => typeof a.text === "string" && a.text !== "")
      .map((a) => ({ level: a.level === "bad" ? "bad" : "warn", text: str(a.text), url: safeUrl(a.url) })),
  };
}

const INBOX_KINDS = ["failed", "review", "input", "deploy-uncertain"] as const;
const INBOX_ACTIONS = [
  "retry",
  "close",
  "approve",
  "approve-note",
  "answer",
  "continue",
  "rollback",
  "hold",
] as const;
export const TEXT_ACTIONS: readonly InboxAction[] = ["approve-note", "answer"];

/** Items without an id or a usable option are dropped: there is nothing to answer them with. */
function parseInbox(v: unknown): InboxItem[] {
  return list(v).flatMap((item): InboxItem[] => {
    const id = str(item.id);
    const options = list(item.options).flatMap((o): InboxOption[] => {
      const action = oneOf(o.action, INBOX_ACTIONS, "retry");
      if (o.action !== action) return [];
      // The API takes text only for approve-note and answer.
      const needsText = o.needsText === true && TEXT_ACTIONS.includes(action);
      return [{ action, label: str(o.label) || ACTION_LABEL[action], needsText }];
    });
    if (!id) return [];
    return [
      {
        id,
        kind: oneOf(item.kind, INBOX_KINDS, "input"),
        loop: str(item.loop),
        repo: str(item.repo),
        issue: numOrNull(item.issue),
        title: str(item.title, "Untitled"),
        url: safeUrl(item.url),
        question: str(item.question),
        since: strOrNull(item.since),
        blocking: str(item.blocking, "nothing"),
        options,
        autoApproveAt: Number.isNaN(Date.parse(str(item.autoApproveAt))) ? null : str(item.autoApproveAt),
      },
    ];
  });
}

/** Validates the top level, then reads everything below it leniently. */
export function parseView(raw: unknown): WorkView {
  if (!isObj(raw)) throw new ViewFormatError("not an object");
  if (raw.schema !== 1) throw new ViewFormatError(`unknown schema ${String(raw.schema)}`);
  const generatedAt = str(raw.generatedAt);
  if (Number.isNaN(Date.parse(generatedAt))) throw new ViewFormatError("no generatedAt");
  const budget = isObj(raw.budget) ? raw.budget : {};
  const queue = isObj(raw.queue) ? raw.queue : {};
  return {
    schema: 1,
    generatedAt,
    budget: {
      verdict: oneOf(budget.verdict, ["normal", "no-opus", "hold"] as const, "unknown"),
      detail: str(budget.detail),
    },
    queue: {
      mode: oneOf(queue.mode, ["off", "shadow", "live"] as const, "off"),
      jobs: list(queue.jobs).map(parseJob),
    },
    loops: list(raw.loops).map(parseLoop),
    recent: list(raw.recent).map((r) => ({
      loop: str(r.loop),
      runId: str(r.runId),
      issue: numOrNull(r.issue),
      title: str(r.title, "Untitled"),
      url: safeUrl(r.url),
      outcome: outcomeOf(r.outcome),
      outcomeText: str(r.outcome).trim(),
      approval: approvalOf(r.approval),
      startedAt: strOrNull(r.startedAt),
      endedAt: strOrNull(r.endedAt),
      durationSec: numOrNull(r.durationSec),
      costUsd: numOrNull(r.costUsd),
      model: str(r.model),
    })),
    events: list(raw.events)
      .filter((e) => typeof e.ts === "string")
      .map((e) => ({
        ts: str(e.ts),
        source: str(e.source),
        type: str(e.type),
        repo: str(e.repo),
        issue: numOrNull(e.issue) || null,
        detail: str(e.detail),
      })),
    inbox: parseInbox(raw.inbox),
    stale: raw.stale === true,
  };
}

// ---------- polling and freshness ----------

export const POLL_BUSY_MS = 15_000;
export const POLL_IDLE_MS = 60_000;
/** The hub writes at least every 2 min while a loop runs; idle writes follow its health runs. */
export const STALE_BUSY_MS = 6 * 60_000;
export const STALE_IDLE_MS = 10 * 60_000;

export function isBusy(view: WorkView | null): boolean {
  if (!view) return false;
  return (
    view.loops.some((l) => l.state === "running") ||
    view.queue.jobs.some((j) => j.status === "running" || j.status === "leased")
  );
}

export function pollInterval(view: WorkView | null): number {
  return isBusy(view) ? POLL_BUSY_MS : POLL_IDLE_MS;
}

export function ageMs(iso: string | null, now: number): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : Math.max(0, now - t);
}

/** Stale when the API says so (over 10 min), or sooner while a loop runs (the hub writes every 2 min then). */
export function isStale(view: WorkView, now: number): boolean {
  return view.stale || ageMs(view.generatedAt, now) > (isBusy(view) ? STALE_BUSY_MS : STALE_IDLE_MS);
}

// ---------- formatting ----------

export function formatAge(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

/** 573 -> "9m 33s", 3725 -> "1h 2m", 42 -> "42s". */
export function formatDuration(sec: number | null): string {
  if (sec === null || sec < 0) return "–";
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function formatCost(usd: number | null): string {
  return usd === null ? "–" : `$${usd.toFixed(2)}`;
}

export function formatClock(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** "claude-sonnet-5-5" -> "Sonnet 5.5"; anything else as is. */
export function formatModel(model: string): string {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d+))?/.exec(model);
  if (!m) return model || "–";
  const family = m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1);
  return `${family} ${m[2]}${m[3] ? `.${m[3]}` : ""}`;
}

export function shortRepo(repo: string): string {
  return repo.split("/").pop() ?? repo;
}

// ---------- steps ----------

/** The ten stages of a loop run, in order, with the words that identify each. */
export const CANONICAL_STEPS = [
  { label: "Approval", match: /approv/i },
  { label: "Plan", match: /plan|spec/i },
  { label: "Branch", match: /branch/i },
  { label: "Build + tests", match: /build|test/i },
  { label: "PR", match: /\bpr\b|pull request/i },
  { label: "CI", match: /\bci\b|checks/i },
  { label: "Preview", match: /preview/i },
  { label: "Merge", match: /merge/i },
  { label: "Deploy", match: /deploy|rollout/i },
  { label: "Verify", match: /verif|smoke/i },
] as const;

/** A short label for a producer step name ("Local build + tests" -> "Build + tests"). */
export function stepLabel(name: string): string {
  return CANONICAL_STEPS.find((s) => s.match.test(name))?.label ?? name;
}

/**
 * The steps to draw. The producer's list wins when it sent one; otherwise the
 * ten canonical stages, with the one matching `current.step` active.
 */
export function stepsFor(current: CurrentRun): Step[] {
  if (current.steps.length > 0) return current.steps;
  const activeLabel = stepLabel(current.step);
  const activeIndex = CANONICAL_STEPS.findIndex((s) => s.label === activeLabel);
  return CANONICAL_STEPS.map((s, i) => ({
    name: s.label,
    state: activeIndex < 0 ? "todo" : i < activeIndex ? "done" : i === activeIndex ? "active" : "todo",
    at: null,
  }));
}

// ---------- queue ----------

export type Column = "queued" | "running" | "done" | "failed";

/** Parked jobs wait on Ve (they are in the inbox): no column, not next up. */
export const COLUMN_OF: Record<Exclude<JobStatus, "parked">, Column> = {
  queued: "queued",
  leased: "running",
  running: "running",
  done: "done",
  failed: "failed",
  dead: "failed",
};

/** Done and failed columns keep the newest few; the rest scroll off. */
export const FINISHED_LIMIT = 8;

function time(iso: string | null): number {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Jobs per column. Queued: ready before backing-off, then priority (higher
 * first), then oldest. Running: oldest start first. Done/failed: newest first.
 */
export function columns(jobs: Job[], now: number): Record<Column, Job[]> {
  const out: Record<Column, Job[]> = { queued: [], running: [], done: [], failed: [] };
  for (const job of jobs) if (job.status !== "parked") out[COLUMN_OF[job.status]].push(job);
  const waiting = (j: Job) => (time(j.notBefore) > now ? 1 : 0);
  out.queued.sort(
    (a, b) => waiting(a) - waiting(b) || b.priority - a.priority || time(a.createdAt) - time(b.createdAt),
  );
  out.running.sort((a, b) => time(a.startedAt) - time(b.startedAt));
  const newest = (a: Job, b: Job) => time(b.endedAt) - time(a.endedAt);
  out.done = out.done.sort(newest).slice(0, FINISHED_LIMIT);
  out.failed = out.failed.sort(newest).slice(0, FINISHED_LIMIT);
  return out;
}

/** Jobs set aside until Ve answers, oldest first. */
export function parkedJobs(jobs: Job[]): Job[] {
  return jobs.filter((j) => j.status === "parked").sort((a, b) => time(a.createdAt) - time(b.createdAt));
}

/** The job the dispatcher takes next: one marked wouldStart, else the head of the queue if it is ready. */
export function nextUp(jobs: Job[], now: number): Job | null {
  const queued = columns(jobs, now).queued;
  const marked = queued.find((j) => j.wouldStart);
  if (marked) return marked;
  const head = queued[0];
  return head && time(head.notBefore) <= now ? head : null;
}

/** Why a job is where it is, in plain English. */
export function jobReason(job: Job, now: number): string {
  if (job.reason) return job.reason;
  if (job.status === "queued" && time(job.notBefore) > now)
    return `backing off until ${formatClock(job.notBefore)}`;
  if (job.status === "dead") return "gave up after repeated failures";
  return "";
}

// ---------- loops ----------

/** What the loop picks up next, in plain English, or null when nothing is lined up. */
export function loopNext(loop: Loop, jobs: Job[], now: number): string | null {
  if (loop.state === "disabled") return null;
  if (loop.needsVe) return "Nothing until you clear the needs-you flag.";
  const queued = columns(jobs, now).queued.filter((j) => j.repo === loop.repo);
  const first = queued[0];
  if (first) return `${first.issue ? `#${first.issue} ` : ""}${first.title}`;
  const buildable = loop.proposals?.approvedBuildable ?? 0;
  if (buildable > 0) return `One of ${buildable} approved ${buildable === 1 ? "proposal" : "proposals"}.`;
  const p = loop.proposals;
  if (p && p.awaitingReview < p.cap) return "New proposals, to refill the review queue.";
  return null;
}

export function lastResultText(result: string): string {
  switch (result) {
    case "OK":
      return "finished OK";
    case "FAILED":
      return "failed";
    case "NOTHING-TO-DO":
      return "had nothing to do";
    default:
      return result ? result.toLowerCase() : "finished";
  }
}

// ---------- errors ----------

export type LoadProblem = "no-route" | "unreadable" | "invalid" | "other";

/**
 * Sorts a load failure: no-route (404, an API without the loops app),
 * unreadable (503 view_not_ready: keep the last view and retry), invalid
 * (502 view_invalid, or a body the parser rejects), or other. "Not written
 * yet" is not an error: getLoopsView returns `{ missing: true }` for it.
 */
export function problemOf(err: unknown): LoadProblem {
  if (err instanceof ViewFormatError) return "invalid";
  if (err instanceof ApiError) {
    if (err.status === 404) return "no-route";
    if (err.status === 503 || err.code === "view_not_ready") return "unreadable";
    if (err.status === 502 || err.code === "view_invalid") return "invalid";
  }
  return "other";
}

export const MISSING_TEXT =
  "The hub hasn't written the work view yet. It does on its next dispatcher tick; this page checks every minute.";

export function describeError(err: unknown): string {
  const code = err instanceof ApiError ? err.code : undefined;
  switch (code) {
    case "self_request":
      return "Opened from server-pc itself. Open the private Commons from your phone or laptop to see this.";
    case "identity_not_ready":
      return "The API is still reading the tailnet owner. Try again in a moment.";
    case "not_owner":
      return "Signed in to Tailscale as someone other than the owner.";
    case "identity_required":
    case "not_via_tailscale":
    case "wrong_host":
      return "No Tailscale identity came with this request. Open the private Commons through its tailnet address.";
  }
  switch (problemOf(err)) {
    case "no-route":
      return "The API doesn't serve the work view yet. It appears once commons-api is updated.";
    case "unreadable":
      return "The work view can't be read right now. Trying again shortly.";
    case "invalid":
      return "The work view the hub wrote couldn't be read. The next write should fix it.";
    default:
      return "The work view couldn't be loaded right now.";
  }
}

// ---------- inbox ----------

export const KIND_LABEL: Record<InboxKind, string> = {
  failed: "Failed",
  review: "Review",
  input: "Needs input",
  "deploy-uncertain": "Deploy check",
};

export const ACTION_LABEL: Record<InboxAction, string> = {
  retry: "Retry",
  close: "Close",
  approve: "Approve",
  "approve-note": "Approve with a note",
  answer: "Answer",
  continue: "Continue",
  rollback: "Roll back",
  hold: "Hold",
};

/** The approval tag. `auto` is the ops hub's, never Ve's. */
export const APPROVAL_LABEL: Record<Approval, { word: string; title: string }> = {
  ve: { word: "you", title: "Approved by you" },
  auto: {
    word: "auto (no objection)",
    title: "Approved by the ops hub after 24 h with no hold, not by you",
  },
  "via-policy": { word: "policy", title: "Approved by the loop's standing policy, not by you" },
  "via-spec": { word: "spec", title: "Part of a spec you approved" },
  "via-request": { word: "request", title: "Part of a request you filed" },
};

/** "Builds automatically in 23 h unless you hold it", or null when the time is unusable. */
export function autoApproveText(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const min = Math.floor((t - now) / 60_000);
  const when = min < 1 ? "any minute now" : min < 60 ? `in ${min} min` : `in ${Math.floor(min / 60)} h`;
  return `Builds automatically ${when} unless you hold it`;
}

/** Local time for a countdown: "14:05" today, "Fri 14:05" on another day. */
export function formatWhen(iso: string, now: number): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const clock = formatClock(iso);
  return d.toDateString() === new Date(now).toDateString()
    ? clock
    : `${d.toLocaleDateString([], { weekday: "short" })} ${clock}`;
}

/** These change something that can't be taken back with one click, so they ask first. */
export function isDestructive(action: InboxAction): boolean {
  return action === "close" || action === "rollback";
}

/** The option that moves things forward gets the primary button. */
const FORWARD: readonly InboxAction[] = ["approve", "retry", "continue", "answer", "approve-note"];

export function primaryOption(options: InboxOption[]): InboxOption | undefined {
  // On a countdown item the hub offers Hold first: the default is to build, so holding is the choice.
  const hold = options.find((o) => o.action === "hold");
  if (hold) return hold;
  return options.find((o) => FORWARD.includes(o.action) && !isDestructive(o.action));
}

/** "Blocks nothing" / "Pauses cardlens deploys". */
export function blockingText(item: InboxItem): string {
  const b = item.blocking.trim();
  if (b === "" || b === "nothing") return "Blocks nothing";
  if (/deploy/i.test(b)) return `Pauses ${item.loop || "this loop's"} deploys`;
  return `Blocks ${b}`;
}

export function blocksSomething(item: InboxItem): boolean {
  const b = item.blocking.trim();
  return b !== "" && b !== "nothing";
}

/** What the inline confirmation asks before a destructive option. */
export function confirmText(item: InboxItem, option: InboxOption): string {
  const what = item.issue !== null ? `#${item.issue}` : "this item";
  if (option.action === "rollback")
    return `Roll back ${item.loop || "this loop"}'s last deploy to the previous version?`;
  return `Close ${what} on GitHub? The loop won't pick it up again.`;
}

export const ACTION_TEXT_MAX = 2000;
export const ACTION_POLL_MS = 2_000;
export const ACTION_WAIT_MS = 60_000;

const IDENTITY_CODES = [
  "self_request",
  "identity_not_ready",
  "not_owner",
  "identity_required",
  "not_via_tailscale",
  "wrong_host",
];

/** A failed POST in one sentence (codes: docs/api-contract.md, loops inbox actions). */
export function describeActionError(err: unknown, now: number = Date.now()): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case "not_offered":
        return "Already handled, or no longer offered. The list refreshes shortly.";
      case "rate_limited": {
        const sec = err.retryAfterSec;
        const when =
          sec === null
            ? "later"
            : sec < 90
              ? "in a minute"
              : `after ${formatClock(new Date(now + sec * 1000).toISOString())}`;
        return `That's the limit of 30 actions an hour. Try again ${when}.`;
      }
      case "inbox_unavailable":
        return "The hub isn't accepting actions yet. Do this on GitHub for now.";
      case "view_not_ready":
      case "view_invalid":
        return "The work view can't be read right now, so the API can't check this. Try again shortly.";
      case "action_header_required":
        return "The API refused the request (missing action header). Reload the page and try again.";
      case "text_required":
        return "Write something first: this option needs a note.";
      case "text_too_long":
        return "That note is over 2000 characters. Shorten it and send again.";
      case "text_not_allowed":
        return "This option doesn't take a note. Send it without one.";
      case "invalid_body":
      case "invalid_inbox_id":
      case "invalid_action":
      case "invalid_text":
        return "The API didn't accept that request. Reload the page and try again.";
    }
    if (err.code && IDENTITY_CODES.includes(err.code)) return describeError(err);
    if (err.status === 401 || err.status === 403)
      return "Not allowed. Only the tailnet owner can act on the inbox.";
    if (err.status === 404) return "The API doesn't take actions yet. It will once commons-api is updated.";
  }
  return "Couldn't send that. Check the connection and try again.";
}

/** When a rate-limit answer says actions may start again, or null. */
export function retryAt(err: unknown, now: number): number | null {
  return err instanceof ApiError && err.code === "rate_limited"
    ? now + (err.retryAfterSec ?? 60) * 1000
    : null;
}
