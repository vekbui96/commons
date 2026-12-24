import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reportOpsCount, requestOpsCount, resetOpsCountState } from "../ops/background";
import { buildToday } from "./today";
import { TODAY_LATE_MS, TODAY_POLL_MS, useToday } from "./useToday";

// The tests' target is public, which has no API: give the client one before it loads.
vi.hoisted(() => vi.stubEnv("VITE_COMMONS_API", "https://api.example.test"));

const EMPTY_VIEW = { schema: 1, stale: false, inbox: [], loops: [] };
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let answer: (url: string) => Promise<Response>;
const flush = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  resetOpsCountState();
  answer = (url) => Promise.resolve(reply(url.includes("/loops/") ? EMPTY_VIEW : { plans: [] }));
  vi.stubGlobal("fetch", (url: RequestInfo | URL) => answer(String(url)));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetOpsCountState();
});

const start = () => {
  const { result } = renderHook(() => useToday());
  return { today: () => buildToday(result.current.sources), retry: () => act(() => result.current.retry()) };
};

describe("useToday", () => {
  it("is clear once all three answered", async () => {
    const { today } = start();
    expect(today().headline).toBe("Checking what's waiting");
    await flush();
    act(() => reportOpsCount(0));
    expect(today()).toMatchObject({ headline: "Nothing is waiting on you", problems: [] });
  });

  it("an Ops count that never comes is a failure, not a zero", async () => {
    const { today } = start();
    await flush(TODAY_LATE_MS + 1);
    expect(today().headline).toBe("Can't tell what's waiting on you");
    expect(today().problems.map((p) => p.name)).toEqual(["Ops"]);
  });

  it("a count that is not a number is a failure too", async () => {
    const { today } = start();
    await flush();
    act(() => reportOpsCount(Number.NaN));
    expect(today().problems.map((p) => p.name)).toEqual(["Ops"]);
  });

  it("a source that breaks later stops 'nothing waiting', and Try again asks again", async () => {
    const { today, retry } = start();
    await flush();
    act(() => reportOpsCount(0));
    const good = answer;
    answer = () => Promise.resolve(reply({ error: "view_not_ready" }, 503));
    await flush(TODAY_POLL_MS);
    expect(today().headline).toBe("Can't tell what's waiting on you");
    expect(today().problems.map((p) => p.name)).toEqual(["Loops", "Plans"]);
    answer = good;
    retry();
    await flush();
    act(() => reportOpsCount(0));
    expect(today().headline).toBe("Nothing is waiting on you");
  });

  it("a source that hangs is late, then lands", async () => {
    let land: (r: Response) => void = () => {};
    const good = answer;
    answer = (url) => (url.includes("/loops/") ? new Promise((r) => (land = r)) : good(url));
    const { today } = start();
    act(() => reportOpsCount(0));
    await flush(TODAY_LATE_MS + 1);
    expect(today().problems.map((p) => p.name)).toEqual(["Loops"]);
    land(reply(EMPTY_VIEW));
    await flush();
    expect(today().headline).toBe("Nothing is waiting on you");
  });

  it("follows a change of the suggestions alone, and uses each answer's own pair", async () => {
    const { today } = start();
    await flush();
    act(() => reportOpsCount(3, Date.now(), false, 1));
    expect(today().headline).toBe("Two things are waiting on you");
    act(() => reportOpsCount(3, Date.now(), false, 3));
    expect(today().headline).toBe("Nothing needs you, just suggestions");
    // The next answer doesn't know: the earlier 3 must not be taken off its count.
    act(() => reportOpsCount(4));
    expect(today().headline).toBe("Four things are waiting on you");
  });

  it("asking Ops again keeps the last count while it waits", () => {
    const { today } = start();
    act(() => reportOpsCount(2));
    act(() => requestOpsCount());
    expect(today().headline).toMatch(/two things/i);
  });
});
