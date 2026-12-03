import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { sampleView } from "./fixture";
import {
  POLL_BUSY_MS,
  POLL_IDLE_MS,
  ViewFormatError,
  columns,
  describeError,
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
  stepLabel,
  stepsFor,
} from "./view";

const NOW = Date.parse("2026-12-02T22:57:00Z");

describe("parseView", () => {
  it("reads the fixture", () => {
    const view = parseView(sampleView(NOW));
    expect(view.budget.verdict).toBe("normal");
    expect(view.queue.mode).toBe("shadow");
    expect(view.queue.jobs).toHaveLength(6);
    expect(view.loops.map((l) => l.state)).toEqual(["running", "idle"]);
    expect(view.loops[0]!.current?.steps).toHaveLength(10);
    expect(view.loops[1]!.needsVe).toBe(true);
    expect(view.recent[0]!.outcome).toBe("rolled-back");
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
