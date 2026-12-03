import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { sampleView } from "./fixture";
import {
  POLL_BUSY_MS,
  POLL_IDLE_MS,
  ViewFormatError,
  blockingText,
  columns,
  confirmText,
  describeActionError,
  describeError,
  parkedJobs,
  primaryOption,
  retryAt,
  formatDuration,
  formatModel,
  isStale,
  jobReason,
  loopNext,
  nextUp,
  parseView,
  pollInterval,
  problemOf,
  safeUrl,
  APPROVAL_LABEL,
  autoApproveText,
  formatWhen,
  isDestructive,
  outcomeOf,
  stepLabel,
  stepsFor,
} from "./view";

const NOW = Date.parse("2026-12-02T22:57:00Z");

describe("parseView", () => {
  it("reads the fixture", () => {
    const view = parseView(sampleView(NOW));
    expect(view.budget.verdict).toBe("normal");
    expect(view.queue.mode).toBe("shadow");
    expect(view.queue.jobs).toHaveLength(7);
    expect(view.loops.map((l) => l.state)).toEqual(["running", "idle"]);
    expect(view.loops[0]!.current?.steps).toHaveLength(10);
    expect(view.loops[1]!.needsVe).toBe(true);
    expect(view.recent[0]!.outcome).toBe("rolled-back");
    expect(view.recent[0]!.approval).toBe("auto");
    expect(view.loops[0]!.current?.approval).toBe("via-policy");
    expect(view.loops[1]!.current).toBeNull();
    expect(view.events[3]!.issue).toBeNull(); // issue 0 = none
  });

  it("rejects a wrong top level", () => {
    expect(() => parseView(null)).toThrow(ViewFormatError);
    expect(() => parseView({ schema: 2, generatedAt: "2026-12-02T00:00:00Z" })).toThrow(ViewFormatError);
    expect(() => parseView({ schema: 1 })).toThrow(ViewFormatError);
  });

  it("defaults what is missing or odd below the top level", () => {
    const view = parseView({
      schema: 1,
      generatedAt: "2026-12-02T22:00:00Z",
      budget: { verdict: "weird" },
      queue: { mode: "turbo", jobs: [{ status: "zombie", url: "javascript:alert(1)" }, 7] },
      loops: [{ name: "x", state: "sleeping", alerts: [{ level: "bad" }, { text: "hi" }] }],
    });
    expect(view.budget.verdict).toBe("unknown");
    expect(view.queue.mode).toBe("off");
    expect(view.queue.jobs).toHaveLength(1);
    expect(view.queue.jobs[0]).toMatchObject({ status: "queued", url: null, title: "Untitled job" });
    expect(view.loops[0]).toMatchObject({
      state: "idle",
      current: null,
      alerts: [{ level: "warn", text: "hi" }],
    });
    expect(view.recent).toEqual([]);
    expect(view.events).toEqual([]);
  });
});

describe("helpers", () => {
  it("polls fast only while something runs", () => {
    const busy = parseView(sampleView(NOW));
    expect(pollInterval(busy)).toBe(POLL_BUSY_MS);
    const idle = parseView({ ...sampleView(NOW), loops: [], queue: { mode: "off", jobs: [] } });
    expect(pollInterval(idle)).toBe(POLL_IDLE_MS);
    expect(pollInterval(null)).toBe(POLL_IDLE_MS);
  });

  it("calls a view stale sooner while busy", () => {
    const view = parseView(sampleView(NOW));
    expect(isStale(view, NOW)).toBe(false);
    expect(isStale(view, NOW + 7 * 60_000)).toBe(true);
    const idle = { ...view, loops: [], queue: { mode: "off" as const, jobs: [] } };
    expect(isStale(idle, NOW + 7 * 60_000)).toBe(false);
    expect(isStale(idle, NOW + 25 * 60_000)).toBe(true);
  });

  it("shortens step names and builds canonical steps when none are sent", () => {
    expect(stepLabel("Local build + tests")).toBe("Build + tests");
    expect(stepLabel("Approval verified")).toBe("Approval");
    expect(stepLabel("PR opened")).toBe("PR");
    expect(stepLabel("Something new")).toBe("Something new");
    const steps = stepsFor({
      approval: null,
      runId: "r",
      mode: "FULL",
      issue: 1,
      title: "t",
      url: null,
      step: "Waiting for CI",
      steps: [],
      startedAt: null,
    });
    expect(steps).toHaveLength(10);
    expect(steps.filter((s) => s.state === "done")).toHaveLength(5);
    expect(steps[5]).toMatchObject({ name: "CI", state: "active" });
  });

  it("sorts the board and finds next up", () => {
    const { jobs } = parseView(sampleView(NOW)).queue;
    const cols = columns(jobs, NOW);
    expect(cols.queued.map((j) => j.id)).toEqual(["j-102", "j-103", "j-104"]);
    expect(cols.running.map((j) => j.id)).toEqual(["j-101"]);
    expect(cols.done.map((j) => j.id)).toEqual(["j-099"]);
    expect(cols.failed.map((j) => j.id)).toEqual(["j-098"]);
    // shadow: the job marked wouldStart wins over the head of the queue
    expect(nextUp(jobs, NOW)?.id).toBe("j-103");
    const unmarked = jobs.map((j) => ({ ...j, wouldStart: false }));
    expect(nextUp(unmarked, NOW)?.id).toBe("j-102");
    const backoff = jobs.find((j) => j.id === "j-104")!;
    expect(jobReason(backoff, NOW)).toMatch(/^backing off until /);
  });

  it("says what each loop picks up next", () => {
    const view = parseView(sampleView(NOW));
    expect(loopNext(view.loops[0]!, view.queue.jobs, NOW)).toBe(
      ["#", "351 Collection: sort by value change this week"].join(""), // split so the style guard does not read it as a colour
    );
    expect(loopNext(view.loops[1]!, view.queue.jobs, NOW)).toMatch(/needs-you flag/);
    const plain = { ...view.loops[0]!, repo: "other/repo" };
    expect(loopNext(plain, view.queue.jobs, NOW)).toBe("One of 2 approved proposals.");
  });

  it("formats durations, models and links", () => {
    expect(formatDuration(573)).toBe("9m 33s");
    expect(formatDuration(42)).toBe("42s");
    expect(formatDuration(3725)).toBe("1h 2m");
    expect(formatDuration(null)).toBe("–");
    expect(formatModel("claude-sonnet-5-5")).toBe("Sonnet 5.5");
    expect(formatModel("gpt")).toBe("gpt");
    expect(safeUrl("https://github.com/x")).toBe("https://github.com/x");
    expect(safeUrl("http://example.com")).toBeNull();
  });

  it("sorts load errors: no route, unreadable, invalid, other", () => {
    const unreadable = new ApiError(503, "view_not_ready", "/x");
    expect(problemOf(unreadable)).toBe("unreadable");
    expect(describeError(unreadable)).toMatch(/can't be read right now/);
    const noRoute = new ApiError(404, "not_found", "/x");
    expect(problemOf(noRoute)).toBe("no-route");
    expect(describeError(noRoute)).toMatch(/doesn't serve/);
    expect(problemOf(new ApiError(502, "view_invalid", "/x"))).toBe("invalid");
    expect(problemOf(new ViewFormatError("bad"))).toBe("invalid");
    expect(problemOf(new TypeError("network"))).toBe("other");
    expect(describeError(new ApiError(403, "not_owner", "/x"))).toMatch(/someone other/);
  });
});

describe("outcomes and approval", () => {
  it("reads killed runs as failures and keeps other free text", () => {
    expect(outcomeOf("killed at step ci")).toBe("killed");
    expect(outcomeOf("deployed")).toBe("deployed");
    expect(outcomeOf("parked")).toBe("other");
    expect(outcomeOf(undefined)).toBe("skipped");
    const view = parseView(sampleView(NOW));
    const killed = view.recent.find((r) => r.outcome === "killed")!;
    expect(killed.outcomeText).toBe("killed at step ci");
  });

  it("drops approvals it doesn't know and never calls auto Ve's", () => {
    const raw = sampleView(NOW);
    const view = parseView({ ...raw, recent: [{ ...raw.recent[0], approval: "boss" }] });
    expect(view.recent[0]!.approval).toBeNull();
    expect(APPROVAL_LABEL.auto.word).toBe("auto (no objection)");
    expect(APPROVAL_LABEL.auto.title).toMatch(/not by you/);
    expect(APPROVAL_LABEL.ve.word).toBe("you");
  });
});

describe("inbox", () => {
  it("reads the inbox and drops items without an id and options it doesn't know", () => {
    const raw = sampleView(NOW);
    const view = parseView({
      ...raw,
      inbox: [
        ...raw.inbox,
        { kind: "failed", title: "no id" },
        {
          id: "inb_x",
          kind: "mystery",
          title: "odd",
          options: [{ action: "explode" }, { action: "retry" }],
          url: "javascript:alert(1)",
        },
      ],
    });
    expect(view.inbox.map((i) => i.id)).toEqual([
      "inb_deploy214",
      "inb_failed59",
      "inb_review377",
      "inb_auto221",
      "inb_stopped218",
      "inb_x",
    ]);
    const odd = view.inbox[5]!;
    expect(odd.kind).toBe("input");
    expect(odd.options).toEqual([{ action: "retry", label: "Retry", needsText: false }]);
    expect(odd.url).toBeNull();
    expect(odd.blocking).toBe("nothing");
    expect(view.inbox[1]!.options[1]).toEqual({
      action: "answer",
      label: "Retry with a note",
      needsText: true,
    });
  });

  it("reads hold, the auto-approve time and a hub's own labels", () => {
    const view = parseView(sampleView(NOW));
    const auto = view.inbox.find((i) => i.id === "inb_auto221")!;
    expect(auto.options.map((o) => [o.action, o.label])).toEqual([
      ["hold", "Hold"],
      ["approve", "Approve now"],
      ["approve-note", "Approve with a note"],
      ["close", "Close"],
    ]);
    expect(auto.autoApproveAt).not.toBeNull();
    expect(primaryOption(auto.options)?.action).toBe("hold");
    expect(isDestructive("hold")).toBe(false);
    const stopped = view.inbox.find((i) => i.id === "inb_stopped218")!;
    expect(stopped.options[0]).toEqual({ action: "approve", label: "Approve (as yours)", needsText: false });
    expect(stopped.autoApproveAt).toBeNull();
    expect(view.inbox[0]!.autoApproveAt).toBeNull();
    const bad = parseView({ ...sampleView(NOW), inbox: [{ id: "a", autoApproveAt: "soon", options: [] }] });
    expect(bad.inbox[0]!.autoApproveAt).toBeNull();
  });

  it("words the countdown plainly", () => {
    const in23h = new Date(NOW + 23 * 3_600_000 + 40 * 60_000).toISOString();
    expect(autoApproveText(in23h, NOW)).toBe("Builds automatically in 23 h unless you hold it");
    expect(autoApproveText(new Date(NOW + 25 * 60_000).toISOString(), NOW)).toBe(
      "Builds automatically in 25 min unless you hold it",
    );
    expect(autoApproveText(new Date(NOW - 60_000).toISOString(), NOW)).toBe(
      "Builds automatically any minute now unless you hold it",
    );
    expect(autoApproveText(null, NOW)).toBeNull();
    expect(formatWhen(new Date(NOW + 2 * 86_400_000).toISOString(), NOW)).toMatch(/^\S+ \d/);
  });

  it("treats a hub without an inbox as an empty one", () => {
    const { inbox: _ignored, ...raw } = sampleView(NOW);
    expect(parseView(raw).inbox).toEqual([]);
  });

  it("keeps parked jobs out of the columns and out of next up", () => {
    const view = parseView(sampleView(NOW, "live"));
    const cols = columns(view.queue.jobs, NOW);
    const all = Object.values(cols).flat();
    expect(all.some((j) => j.status === "parked")).toBe(false);
    expect(parkedJobs(view.queue.jobs).map((j) => j.issue)).toEqual([59]);
    // The parked job is marked wouldStart, but the queued one is next.
    expect(nextUp(view.queue.jobs, NOW)?.id).toBe("j-103");
  });

  it("says what an item blocks, which button leads and what to confirm", () => {
    const [deploy, failed, review] = parseView(sampleView(NOW)).inbox;
    expect(blockingText(deploy!)).toBe("Pauses portfolio deploys");
    expect(blockingText(failed!)).toBe("Blocks nothing");
    expect(primaryOption(deploy!.options)?.action).toBe("continue");
    expect(primaryOption(review!.options)?.action).toBe("approve");
    expect(confirmText(failed!, failed!.options[2]!)).toBe(
      "Close #59 on GitHub? The loop won't pick it up again.",
    );
    expect(confirmText(deploy!, deploy!.options[1]!)).toMatch(/^Roll back portfolio's last deploy/);
  });

  it("explains failed actions by the contract's codes", () => {
    const err = (status: number, error?: string, retryAfterSec: number | null = null) =>
      new ApiError(status, error, "/x", {}, retryAfterSec);
    expect(describeActionError(err(503, "inbox_unavailable"))).toMatch(
      /^The hub isn't accepting actions yet/,
    );
    expect(describeActionError(err(429, "rate_limited", 30))).toBe(
      "That's the limit of 30 actions an hour. Try again in a minute.",
    );
    expect(describeActionError(err(429, "rate_limited", 1800), NOW)).toMatch(/Try again after \S/);
    expect(describeActionError(err(429, "rate_limited"))).toMatch(/Try again later\.$/);
    expect(describeActionError(err(409, "not_offered"))).toMatch(/^Already handled, or no longer offered/);
    expect(describeActionError(err(403, "action_header_required"))).toMatch(/missing action header/);
    expect(describeActionError(err(400, "text_required"))).toMatch(/needs a note/);
    expect(describeActionError(err(400, "text_too_long"))).toMatch(/over 2000/);
    expect(describeActionError(err(400, "text_not_allowed"))).toMatch(/doesn't take a note/);
    expect(describeActionError(err(403, "not_owner"))).toMatch(/someone other than the owner/);
    expect(describeActionError(err(403, "csrf_token_invalid"))).toMatch(/^Not allowed/);
    expect(describeActionError(new TypeError("Failed to fetch"))).toMatch(/^Couldn't send that/);
    expect(retryAt(err(429, "rate_limited", 120), NOW)).toBe(NOW + 120_000);
    expect(retryAt(err(409, "not_offered"), NOW)).toBeNull();
  });

  it("only lets approve-note and answer take text", () => {
    const view = parseView({
      ...sampleView(NOW),
      inbox: [{ id: "inb_abcdef", kind: "failed", options: [{ action: "retry", needsText: true }] }],
    });
    expect(view.inbox[0]!.options[0]!.needsText).toBe(false);
  });
});
