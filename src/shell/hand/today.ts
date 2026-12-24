import type { OpsCountState } from "../ops/background";
import { OPS_TAB_ID } from "../ops/config";

/**
 * What the private homepage says is waiting. Pure: three sources in, one headline and a few rows
 * out. The rule that matters: it says "Nothing is waiting on you" only when Ops AND Loops both
 * answered with fresh data. Anything else says what is missing.
 *
 * The hub's steering suggestions are for whenever: when their number is known they leave the count
 * and get one quiet row. When it isn't, they stay in the count.
 */

// ---------- sources ----------

export interface Source<T> {
  status: "loading" | "ok" | "failed";
  /** The last good answer, kept through a failure. */
  data: T | null;
  /** The source says its own data is old. */
  stale?: boolean;
}

export interface WaitingItem {
  id: string;
  /** The view's kinds, plus "stopped": a review whose auto-approved build stopped before the merge. */
  kind: "failed" | "review" | "input" | "deploy-uncertain" | "paused" | "stopped";
  loop: string;
  title: string;
}

export interface RunningLoop {
  loop: string;
  title: string;
  /** "step 6 of 11", or "" when the run lists no steps. */
  step: string;
}

export interface LoopsToday {
  /** Waiting on a person; items the hub will approve by itself are left out, as in Ops. */
  waiting: WaitingItem[];
  /** Loops stopped until someone clears them, with no inbox item of their own. */
  stopped: string[];
  running: RunningLoop[];
}

export interface PlansToday {
  plans: number;
  questions: number;
  /** The plan's title when there is just one. */
  title: string | null;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

const KINDS = ["failed", "review", "input", "deploy-uncertain", "paused"] as const;

const LOOP_NAMES: Readonly<Record<string, string>> = {
  cardlens: "CardLens",
  portfolio: "Portfolio",
  commons: "Commons",
};
export const loopName = (id: string): string => LOOP_NAMES[id] ?? id;

function listOf(value: unknown, what: string): Obj[] {
  // A missing list is not an empty one: reading it as empty would say "nothing waiting".
  if (!Array.isArray(value)) throw new Error(`the work view has no ${what}`);
  return value.filter(isObj);
}

/** Reads GET /api/apps/loops/view (docs/api-contract.md, `loops`). Throws when it can't be trusted. */
export function readLoops(body: unknown): { data: LoopsToday; stale: boolean } {
  if (!isObj(body) || body.schema !== 1) throw new Error("not a work view (schema 1)");
  const inbox = listOf(body.inbox, "inbox");
  const loops = listOf(body.loops, "loops");
  const waiting = inbox
    .filter((i) => Number.isNaN(Date.parse(str(i.autoApproveAt))))
    .map((i, n): WaitingItem => {
      const known = KINDS.find((k) => k === i.kind) ?? "input";
      // Ops counts a stopped build among its own (unlike a plain approval), so it must not be added again.
      const kind = known === "review" && i.autoStopped === true ? "stopped" : known;
      return { id: str(i.id) || `item-${n}`, kind, loop: str(i.loop), title: str(i.title) || "Untitled" };
    });
  const running = loops
    .filter((l) => l.state === "running")
    .map((l): RunningLoop => {
      const current = isObj(l.current) ? l.current : {};
      const steps = Array.isArray(current.steps) ? current.steps.filter(isObj) : [];
      const active = steps.findIndex((s) => s.state === "active");
      return {
        loop: str(l.name),
        title: str(current.title),
        step: active >= 0 ? `step ${active + 1} of ${steps.length}` : "",
      };
    });
  const stopped = loops
    .filter((l) => l.needsVe === true && !waiting.some((w) => w.loop === l.name))
    .map((l) => str(l.name));
  return { data: { waiting, stopped, running }, stale: body.stale === true };
}

/** Reads GET /api/apps/plans/plans: open questions in plans that are still going. */
export function readPlans(body: unknown): { data: PlansToday; stale: boolean } {
  if (!isObj(body)) throw new Error("not a plans answer");
  const open = listOf(body.plans, "plans").filter(
    (p) =>
      typeof p.openQuestions === "number" &&
      p.openQuestions > 0 &&
      p.status !== "done" &&
      p.status !== "parked",
  );
  return {
    data: {
      plans: open.length,
      questions: open.reduce((sum, p) => sum + (p.openQuestions as number), 0),
      title: open.length === 1 ? str(open[0]!.title) || null : null,
    },
    stale: false,
  };
}

// ---------- the panel ----------

export interface TodayRow {
  key: string;
  text: string;
  side: string;
  to: string;
  /** Not waiting on anyone: set in quieter type. */
  quiet?: boolean;
}

export interface Problem {
  name: string;
  text: string;
}

export interface Today {
  headline: string;
  /** Still asking, with nothing to say yet. */
  loading: boolean;
  rows: TodayRow[];
  problems: Problem[];
}

export interface TodaySources {
  ops: OpsCountState;
  loops: Source<LoopsToday>;
  plans: Source<PlansToday>;
}

const NUMBERS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const word = (n: number) => NUMBERS[n] ?? String(n);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const VERB: Record<WaitingItem["kind"], string> = {
  failed: "Failed",
  review: "Approve",
  input: "Answer",
  "deploy-uncertain": "Check the deploy",
  paused: "Paused",
  stopped: "Stopped before merge",
};

const LOOPS = "/apps/loops-queue";
/** Waiting rows shown one by one; the rest are counted in one row. */
const SHOWN = 2;

/** Whether a source's last answer can be taken as how things are now. */
const fresh = (s: { status: string; stale?: boolean }) => s.status === "ok" && s.stale !== true;

/** What Ops counts apart from its suggestions; all of it when it doesn't say how many those are. */
const opsWaiting = (ops: OpsCountState): number => (ops.needsYou ?? 0) - (ops.suggestions ?? 0);

/**
 * How many things wait. Ops counts everything except plain approvals (it already includes the loops'
 * failures and questions), so the two are combined, never added twice.
 */
export function waitingCount({ ops, loops }: Pick<TodaySources, "ops" | "loops">): number {
  const items = loops.data?.waiting ?? [];
  const reviews = items.filter((i) => i.kind === "review").length;
  const others = items.length - reviews + (loops.data?.stopped.length ?? 0);
  return Math.max(opsWaiting(ops), others) + reviews;
}

function headline(sources: TodaySources, count: number): { text: string; loading: boolean } {
  const { ops, loops } = sources;
  const both = [
    { ...ops, data: ops.needsYou },
    { ...loops, data: loops.data },
  ];
  const certain = both.every(fresh);
  const things = `${word(count)} ${count === 1 ? "thing" : "things"}`;
  if (count > 0) {
    if (certain) return { text: `${things} ${count === 1 ? "is" : "are"} waiting on you`, loading: false };
    // Old answers may have been dealt with since; a source that never answered can only add more.
    if (both.some((s) => s.data !== null && !fresh(s) && s.status !== "loading"))
      return { text: `${things} ${count === 1 ? "was" : "were"} waiting at the last check`, loading: false };
    return {
      text: `At least ${things.toLowerCase()} ${count === 1 ? "is" : "are"} waiting on you`,
      loading: false,
    };
  }
  if (certain) {
    const suggestions = ops.suggestions ?? 0;
    if (suggestions > 0)
      return {
        text: `Nothing needs you, just ${suggestions === 1 ? "a suggestion" : "suggestions"}`,
        loading: false,
      };
    return { text: "Nothing is waiting on you", loading: false };
  }
  if (both.some((s) => s.status === "loading") && !both.some((s) => s.status === "failed"))
    return { text: "Checking what's waiting", loading: true };
  return { text: "Can't tell what's waiting on you", loading: false };
}

export function buildToday(sources: TodaySources): Today {
  const { ops, loops, plans } = sources;
  const count = waitingCount(sources);
  const { text, loading } = headline(sources, count);

  const rows: TodayRow[] = [];
  const items = loops.data?.waiting ?? [];
  const stopped = loops.data?.stopped ?? [];
  const named = [
    ...stopped.map((loop) => ({
      key: `stop-${loop}`,
      text: "Stopped until you clear it",
      side: loopName(loop),
    })),
    ...items.map((i) => ({ key: i.id, text: `${VERB[i.kind]}: ${i.title}`, side: loopName(i.loop) })),
  ];
  rows.push(...named.slice(0, SHOWN).map((r) => ({ ...r, to: LOOPS })));
  const moreInLoops = named.length - Math.min(named.length, SHOWN);
  if (moreInLoops > 0)
    rows.push({
      key: "more",
      text: `${plural(moreInLoops, "more", "more")} like these`,
      side: "Loops",
      to: LOOPS,
    });
  // What Ops has beyond the loops' own items.
  const reviews = items.filter((i) => i.kind === "review").length;
  const onlyOps = opsWaiting(ops) - (named.length - reviews);
  if (onlyOps > 0)
    rows.push({
      key: "ops",
      text:
        named.length > 0
          ? `${plural(onlyOps, "more thing")} to look at`
          : `${plural(onlyOps, "thing")} to look at`,
      side: "Ops",
      to: "/tab/ops",
    });

  const running = loops.data?.running ?? [];
  if (running.length === 1) {
    const [run] = running;
    rows.push({
      key: "running",
      text: run!.title ? `Building: ${run!.title}` : "A loop is running",
      side: [loopName(run!.loop), run!.step].filter(Boolean).join(", "),
      to: LOOPS,
    });
  } else if (running.length > 1) {
    rows.push({
      key: "running",
      text: `${word(running.length)} loops are building`,
      side: running.map((r) => loopName(r.loop)).join(", "),
      to: LOOPS,
    });
  }

  if (plans.data && plans.data.plans > 0) {
    const { plans: n, questions, title } = plans.data;
    rows.push({
      key: "plans",
      text: title ? `Open questions: ${title}` : `Open questions in ${n} plans`,
      side: plural(questions, "question"),
      to: "/apps/plans",
    });
  }

  if (ops.suggestions)
    rows.push({
      key: "suggestions",
      text: plural(ops.suggestions, "suggestion"),
      side: "Ops",
      to: "/tab/ops/needs",
      quiet: true,
    });

  const problems: Problem[] = [];
  const check = (name: string, s: { status: string; stale?: boolean }, has: boolean) => {
    if (s.status === "failed")
      problems.push({
        name,
        text: has ? `${name} isn't answering; showing its last answer.` : `${name} isn't answering.`,
      });
    else if (s.stale) problems.push({ name, text: `${name} hasn't updated for a while.` });
  };
  check("Ops", ops, ops.needsYou !== null);
  check("Loops", loops, loops.data !== null);
  check("Plans", plans, plans.data !== null);

  return { headline: text, loading, rows, problems };
}

// ---------- live labels on cards ----------

export interface Live {
  n: number;
  word: string;
}

/** A card's count, by card key. Nothing for a source that never answered. */
export function liveLabels(
  sources: TodaySources,
  badges: Readonly<Record<string, number>>,
): Record<string, Live> {
  const live: Record<string, Live> = {};
  // Ops' own count leaves plain approvals out, so next to the headline it must not read as a second total.
  for (const [tabId, n] of Object.entries(badges))
    if (n > 0) live[`tab-${tabId}`] = { n, word: tabId === OPS_TAB_ID ? "in Ops" : "waiting" };
  const running = sources.loops.data?.running.length ?? 0;
  if (running > 0) live["loops-queue"] = { n: running, word: "running" };
  const questions = sources.plans.data?.questions ?? 0;
  if (questions > 0) live.plans = { n: questions, word: questions === 1 ? "question" : "questions" };
  return live;
}
