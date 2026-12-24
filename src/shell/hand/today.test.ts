import { describe, expect, it } from "vitest";
import { ALL_DOWN, BUSY, CLEAR, LOADING, ONLY_SUGGESTIONS, SUGGESTING } from "./fixtures";
import { buildToday, liveLabels, readLoops, readPlans, waitingCount, type TodaySources } from "./today";

const NOTHING = "Nothing is waiting on you";
const view = (more: object = {}) => ({ schema: 1, stale: false, inbox: [], loops: [], ...more });

describe("what's waiting", () => {
  it("says nothing is waiting only when Ops and Loops both answered, fresh", () => {
    expect(buildToday(CLEAR)).toMatchObject({ headline: NOTHING, rows: [], problems: [] });
  });

  // Every other combination of the two sources, with nothing known to be waiting.
  const ops: TodaySources["ops"][] = [
    { status: "ok", needsYou: 0, stale: false },
    { status: "ok", needsYou: 0, stale: true },
    { status: "loading", needsYou: null, stale: false },
    { status: "loading", needsYou: 0, stale: false },
    { status: "failed", needsYou: null, stale: false },
    { status: "failed", needsYou: 0, stale: false },
  ];
  const none = { waiting: [], stopped: [], running: [] };
  const loops: TodaySources["loops"][] = [
    { status: "ok", data: none },
    { status: "ok", data: none, stale: true },
    { status: "loading", data: null },
    { status: "loading", data: none },
    { status: "failed", data: null },
    { status: "failed", data: none },
  ];
  it.each(ops.flatMap((o, i) => loops.map((l, j) => [i, j, o, l] as const)).filter(([i, j]) => i + j > 0))(
    "never says so otherwise (ops %i, loops %i)",
    (_i, _j, o, l) => {
      const today = buildToday({ ...CLEAR, ops: o, loops: l });
      expect(today.headline).not.toBe(NOTHING);
      const failed = [o, l].some((s) => s.status === "failed");
      if (failed) {
        expect(today.headline).toBe("Can't tell what's waiting on you");
        expect(today.problems.length).toBeGreaterThan(0);
      }
    },
  );

  it("names every source that isn't answering", () => {
    expect(buildToday(ALL_DOWN).problems.map((p) => p.text)).toEqual([
      "Ops isn't answering.",
      "Loops isn't answering.",
      "Plans isn't answering.",
    ]);
    expect(buildToday(LOADING)).toMatchObject({ headline: "Checking what's waiting", loading: true });
  });

  it("counts Ops and the loops together, never twice", () => {
    // Ops' 2 already holds the loop's question; the approval is on top.
    expect(waitingCount(BUSY)).toBe(3);
    const today = buildToday(BUSY);
    expect(today.headline).toBe("Three things are waiting on you");
    expect(today.rows.map((r) => r.text)).toEqual([
      "Approve: Sample screen",
      "Answer: Which sample first?",
      "1 more thing to look at",
      "Building: Sample page",
      "Open questions in 2 plans",
    ]);
  });

  it("says so when the count may be short or old", () => {
    expect(buildToday({ ...BUSY, ops: LOADING.ops }).headline).toBe("At least two things are waiting on you");
    const old = buildToday({ ...BUSY, loops: { ...BUSY.loops, status: "failed" } });
    expect(old.headline).toBe("Three things were waiting at the last check");
    expect(old.problems[0]!.text).toBe("Loops isn't answering; showing its last answer.");
    expect(buildToday({ ...BUSY, ops: ALL_DOWN.ops }).headline).toBe(
      "At least two things are waiting on you",
    );
  });

  it("shows two items and counts the rest", () => {
    const waiting = Array.from({ length: 6 }, (_, i) => ({
      id: String(i),
      kind: "input" as const,
      loop: "x",
      title: `Item ${i}`,
    }));
    const today = buildToday({
      ...CLEAR,
      ops: { ...CLEAR.ops, needsYou: 6 },
      loops: { status: "ok", data: { ...none, waiting } },
    });
    expect(today.rows.map((r) => r.text)).toEqual(["Answer: Item 0", "Answer: Item 1", "4 more like these"]);
  });

  it("labels cards with live counts, and leaves out what it doesn't know", () => {
    // "2 in Ops", never "2 waiting": the headline says 3 (Ops leaves approvals out).
    expect(liveLabels(BUSY, { ops: 2, consulting: 1 })).toEqual({
      "tab-ops": { n: 2, word: "in Ops" },
      "tab-consulting": { n: 1, word: "waiting" },
      "loops-queue": { n: 1, word: "running" },
      plans: { n: 5, word: "questions" },
    });
    expect(liveLabels(ALL_DOWN, {})).toEqual({});
  });
});

describe("the hub's suggestions", () => {
  const quiet = (s: TodaySources) => buildToday(s).rows.filter((r) => r.quiet);

  it("leave the count and get one quiet row that opens them", () => {
    // Ops' 10 = the loop's question, one of its own and 8 suggestions; the approval is on top.
    expect(waitingCount(SUGGESTING)).toBe(3);
    const today = buildToday(SUGGESTING);
    expect(today.headline).toBe("Three things are waiting on you");
    expect(today.rows.map((r) => r.text)).toContain("1 more thing to look at");
    expect(quiet(SUGGESTING)).toEqual([
      { key: "suggestions", text: "8 suggestions", side: "Ops", to: "/tab/ops/needs", quiet: true },
    ]);
    // The card still says what Ops itself says.
    expect(liveLabels(SUGGESTING, { ops: 10 })["tab-ops"]).toEqual({ n: 10, word: "in Ops" });
  });

  it("not known: everything stays in the count, with no row", () => {
    const today = buildToday({ ...CLEAR, ops: { status: "ok", needsYou: 8, stale: false } });
    expect(today.headline).toBe("Eight things are waiting on you");
    expect(today.rows.map((r) => r.text)).toEqual(["8 things to look at"]);
  });

  it("0: no row", () => {
    const none = { ...CLEAR, ops: { ...CLEAR.ops, suggestions: 0 } };
    expect(buildToday(none)).toMatchObject({ headline: NOTHING, rows: [] });
    const two = buildToday({ ...CLEAR, ops: { ...CLEAR.ops, needsYou: 2, suggestions: 0 } });
    expect(two.headline).toBe("Two things are waiting on you");
    expect(two.rows.map((r) => r.text)).toEqual(["2 things to look at"]);
  });

  it("nothing but suggestions: needs nobody, and says they are there", () => {
    expect(buildToday(ONLY_SUGGESTIONS).headline).toBe("Nothing needs you, just suggestions");
    expect(buildToday(ONLY_SUGGESTIONS).rows.map((r) => r.text)).toEqual(["8 suggestions"]);
    const one = { ...CLEAR, ops: { ...CLEAR.ops, needsYou: 1, suggestions: 1 } };
    expect(buildToday(one).headline).toBe("Nothing needs you, just a suggestion");
    expect(quiet(one)[0]!.text).toBe("1 suggestion");
  });

  it.each([
    ["Ops failed", { ...ONLY_SUGGESTIONS, ops: { ...ONLY_SUGGESTIONS.ops, status: "failed" } }],
    ["Loops failed", { ...ONLY_SUGGESTIONS, loops: ALL_DOWN.loops }],
    ["Loops is old", { ...ONLY_SUGGESTIONS, loops: { ...CLEAR.loops, stale: true } }],
  ] as [string, TodaySources][])("never 'nothing' when %s, but still shown", (_what, sources) => {
    const today = buildToday(sources);
    expect(today.headline).toBe("Can't tell what's waiting on you");
    expect(today.problems).toHaveLength(1);
    expect(quiet(sources)).toHaveLength(1);
  });

  it("never 'nothing' when Ops' data is old (the hub then sends no suggestions)", () => {
    const today = buildToday({ ...CLEAR, ops: { status: "ok", needsYou: 8, stale: true } });
    expect(today.headline).toBe("Eight things were waiting at the last check");
    expect(today.rows.map((r) => r.text)).toEqual(["8 things to look at"]);
  });
});

describe("reading the sources", () => {
  it("leaves out what the hub approves by itself", () => {
    const inbox = [
      { id: "1", kind: "review", loop: "x", title: "Auto", autoApproveAt: "2026-01-01T00:00:00Z" },
      { id: "2", kind: "review", loop: "x", title: "Mine", autoApproveAt: null },
    ];
    expect(readLoops(view({ inbox })).data.waiting.map((w) => w.title)).toEqual(["Mine"]);
  });

  it("doesn't add a stopped build to Ops' count, which already has it", () => {
    const inbox = [
      { id: "1", kind: "review", loop: "x", title: "Stopped one", autoStopped: true },
      { id: "2", kind: "review", loop: "x", title: "Plain one" },
      { id: "3", kind: "paused", loop: "x", title: "Loop is off" },
    ];
    const { data } = readLoops(view({ inbox }));
    // Ops' 2 = the stopped build and the paused loop; only the plain approval is on top.
    const sources = { ...CLEAR, ops: { ...CLEAR.ops, needsYou: 2 }, loops: { status: "ok" as const, data } };
    expect(waitingCount(sources)).toBe(3);
    const rows = buildToday(sources).rows.map((r) => r.text);
    expect(rows).toEqual(["Stopped before merge: Stopped one", "Approve: Plain one", "1 more like these"]);
    expect(data.waiting[2]!.kind).toBe("paused");
  });

  it("counts a kind it doesn't know as waiting", () => {
    const inbox = [{ id: "1", kind: "something-new", loop: "x", title: "New" }];
    const { data } = readLoops(view({ inbox }));
    const loops = { status: "ok" as const, data };
    expect(buildToday({ ...CLEAR, loops }).headline).toBe("One thing is waiting on you");
  });

  it("finds the running step and a stopped loop with no item of its own", () => {
    const loops = [
      {
        name: "a",
        state: "running",
        current: { title: "T", steps: [{ state: "done" }, { state: "active" }] },
      },
      { name: "b", state: "idle", needsVe: true },
    ];
    expect(readLoops(view({ loops })).data).toMatchObject({
      running: [{ loop: "a", title: "T", step: "step 2 of 2" }],
      stopped: ["b"],
    });
  });

  it("refuses an answer it can't trust instead of reading it as empty", () => {
    for (const bad of [null, [], "x", {}, { schema: 2 }, view({ inbox: undefined }), view({ loops: null })])
      expect(() => readLoops(bad)).toThrow();
    for (const bad of [null, {}, { plans: "no" }]) expect(() => readPlans(bad)).toThrow();
  });

  it("counts open questions of plans still going", () => {
    const plans = [
      { title: "A", status: "approved", openQuestions: 3 },
      { title: "B", status: "done", openQuestions: 9 },
      { title: "C", status: "in-progress", openQuestions: 0 },
    ];
    expect(readPlans({ plans }).data).toEqual({ plans: 1, questions: 3, title: "A" });
  });
});
