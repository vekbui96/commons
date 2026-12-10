import { afterEach, describe, expect, it, vi } from "vitest";
import {
  API_BASE,
  ApiUnavailableError,
  HEALTH_TIMEOUT_MS,
  REACHABILITY_TTL_MS,
  apiUrl,
  appApiUrl,
  checkReachable,
  getHealth,
  getLoopsView,
  getResumeAiPrivacy,
  setResumeAiPrivacy,
  getLoopsActionStatus,
  postLoopsAction,
  ACTION_HEADER,
  ApiError,
  hasApi,
  normaliseBase,
  resetReachability,
  resetSession,
  resolveApiBase,
  getSession,
  sendJson,
  sendBinary,
  getBlob,
  getBlobWithHeaders,
  TOKEN_HEADER,
} from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api client", () => {
  it("has no backend while VITE_COMMONS_API is unset", () => {
    expect(API_BASE).toBeNull();
    expect(hasApi()).toBe(false);
    expect(() => apiUrl("/api/health")).toThrow(ApiUnavailableError);
  });

  it("normalises the configured base", () => {
    expect(normaliseBase(undefined)).toBeNull();
    expect(normaliseBase("  ")).toBeNull();
    expect(normaliseBase("https://api.example/")).toBe("https://api.example");
  });

  it("builds core and per-app URLs per the contract", () => {
    const base = "https://api.example";
    expect(apiUrl("/api/health", base)).toBe("https://api.example/api/health");
    expect(appApiUrl("units", "/history", base)).toBe("https://api.example/api/apps/units/history");
    expect(appApiUrl("units", "", base)).toBe("https://api.example/api/apps/units/");
  });

  it("fetches health from the configured base", async () => {
    const body = { ok: true, service: "commons", db: "ok", schemaVersion: 1, apps: [] };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(getHealth("https://api.example")).resolves.toEqual(body);
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.example/api/health");
  });
});

describe("api base per build target", () => {
  it("uses the same origin on the private build and nothing on the public one", () => {
    expect(resolveApiBase("private", undefined)).toBe("");
    expect(resolveApiBase("public", undefined)).toBeNull();
    expect(resolveApiBase("public", "https://api.example/")).toBe("https://api.example");
    expect(apiUrl("/api/health", resolveApiBase("private", undefined))).toBe("/api/health");
    expect(hasApi("")).toBe(true);
  });
});

describe("reachability", () => {
  afterEach(() => {
    resetReachability();
    vi.useRealTimers();
  });

  const healthy = () =>
    new Response(JSON.stringify({ ok: true, service: "commons", db: "ok", schemaVersion: 1, apps: [] }));

  it("is false without a base and never fetches", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(checkReachable(null)).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("caches one health check per base", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(healthy()));
    vi.stubGlobal("fetch", fetchMock);
    const [a, b] = await Promise.all([checkReachable("", 1000), checkReachable("", 2000)]);
    expect([a, b]).toEqual([true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await checkReachable("", 1000 + REACHABILITY_TTL_MS + 1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("counts network errors and 503 as unreachable, without throwing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(checkReachable("https://a.example")).resolves.toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    await expect(checkReachable("https://b.example")).resolves.toBe(false);
  });

  it("gives up after the timeout", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(
          (_url: string, init: RequestInit) =>
            new Promise((_, reject) =>
              init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
            ),
        ),
    );
    const result = checkReachable("https://slow.example");
    await vi.advanceTimersByTimeAsync(HEALTH_TIMEOUT_MS + 1);
    await expect(result).resolves.toBe(false);
  });
});

describe("session and writes", () => {
  afterEach(() => resetSession());

  it("sends the session's token on writes and retries once with a fresh one", async () => {
    let token = "t1";
    const fetchMock = vi.fn().mockImplementation((url: string, init: RequestInit = {}) => {
      if (url === "/api/session") {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: true, login: "me@example.com", csrfToken: token })),
        );
      }
      const sent = (init.headers as Record<string, string>)[TOKEN_HEADER];
      if (sent !== "t2") {
        return Promise.resolve(
          new Response(JSON.stringify({ error: "csrf_token_invalid" }), { status: 403 }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ saved: true })));
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(getSession("")).resolves.toMatchObject({ login: "me@example.com" });
    token = "t2"; // the API restarted
    await expect(sendJson("/api/apps/x/thing", "PUT", { a: 1 }, "")).resolves.toEqual({ saved: true });
    const last = fetchMock.mock.calls.at(-1)!;
    expect(last[1].method).toBe("PUT");
    expect(last[1].body).toBe('{"a":1}');
  });

  it("surfaces the API's error code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "not_owner" }), { status: 403 })),
    );
    await expect(getSession("")).rejects.toMatchObject({ name: "ApiError", status: 403, code: "not_owner" });
  });
});

describe("getLoopsView", () => {
  const base = "https://api.example";
  const answer = (status: number, body: unknown) =>
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));

  it("returns the view, or missing when the hub hasn't written it", async () => {
    answer(200, { schema: 1, generatedAt: "2026-12-02T22:00:00Z", stale: false });
    await expect(getLoopsView(base)).resolves.toEqual({
      missing: false,
      body: { schema: 1, generatedAt: "2026-12-02T22:00:00Z", stale: false },
    });
    answer(200, { schema: 1, missing: true });
    await expect(getLoopsView(base)).resolves.toEqual({ missing: true });
  });

  it("throws the API's error codes for 503 and 502", async () => {
    answer(503, { ok: false, error: "view_not_ready" });
    await expect(getLoopsView(base)).rejects.toMatchObject({ status: 503, code: "view_not_ready" });
    answer(502, { ok: false, error: "view_invalid" });
    await expect(getLoopsView(base)).rejects.toBeInstanceOf(ApiError);
  });
});

describe("loop actions", () => {
  afterEach(() => resetSession());

  function stub(answer: (url: string, init: RequestInit) => [number, unknown]) {
    const fetchMock = vi.fn().mockImplementation((url: string, init: RequestInit = {}) => {
      if (url === "/api/session") {
        return Promise.resolve(new Response(JSON.stringify({ ok: true, login: "me", csrfToken: "t" })));
      }
      const [status, body] = answer(url, init);
      return Promise.resolve(new Response(JSON.stringify(body), { status }));
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("posts an action with the guard header and the session token", async () => {
    const fetchMock = stub(() => [202, { requestId: "r-1" }]);
    await expect(
      postLoopsAction({ inboxId: "inb_a", action: "answer", text: "use the blue one" }, ""),
    ).resolves.toEqual({ requestId: "r-1" });
    const [url, init] = fetchMock.mock.calls.at(-1)! as [string, RequestInit];
    expect(url).toBe("/api/apps/loops/actions");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers[ACTION_HEADER]).toBe("1");
    expect(headers[TOKEN_HEADER]).toBe("t");
    expect(JSON.parse(init.body as string)).toEqual({
      inboxId: "inb_a",
      action: "answer",
      text: "use the blue one",
    });
  });

  it("throws the API's codes (409, 429, 503 inbox_unavailable) and a missing requestId", async () => {
    for (const [status, error] of [
      [409, "not_offered"],
      [429, "rate_limited"],
      [503, "inbox_unavailable"],
    ] as const) {
      stub(() => [status, { ok: false, error }]);
      await expect(postLoopsAction({ inboxId: "inb_a", action: "retry" }, "")).rejects.toMatchObject({
        name: "ApiError",
        status,
        code: error,
      });
    }
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) =>
        Promise.resolve(
          url === "/api/session"
            ? new Response(JSON.stringify({ ok: true, login: "me", csrfToken: "t" }))
            : new Response(JSON.stringify({ ok: false, error: "rate_limited" }), {
                status: 429,
                headers: { "Retry-After": "120" },
              }),
        ),
      ),
    );
    await expect(postLoopsAction({ inboxId: "inb_a", action: "retry" }, "")).rejects.toMatchObject({
      retryAfterSec: 120,
    });
    stub(() => [202, {}]);
    await expect(postLoopsAction({ inboxId: "inb_a", action: "retry" }, "")).rejects.toThrow(/requestId/);
  });

  it("reads a request's status, treating anything unknown as pending", async () => {
    const fetchMock = stub(() => [200, { status: "rejected", detail: "already handled" }]);
    await expect(getLoopsActionStatus("r 1", "")).resolves.toEqual({
      status: "rejected",
      detail: "already handled",
    });
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/apps/loops/actions/r%201");
    stub(() => [200, { status: "pending", detail: null }]);
    await expect(getLoopsActionStatus("r-2", "")).resolves.toEqual({ status: "pending", detail: "" });
    stub(() => [200, { status: "weird" }]);
    await expect(getLoopsActionStatus("r-2", "")).resolves.toEqual({ status: "pending", detail: "" });
  });
});

describe("resume tailor AI privacy", () => {
  afterEach(() => resetSession());

  const answer = {
    ok: true,
    installed: true,
    providers: [
      { id: "claude", label: "Claude (Anthropic)", privateData: true, fixed: true, enabled: true },
      { id: "codex", label: "Codex (OpenAI)", privateData: false, fixed: false, enabled: true },
      { id: "ollama", label: "Ollama (local model)", privateData: "yes", fixed: false, enabled: false },
    ],
    updatedAt: "2026-12-04T19:00:00.000Z",
    history: [{ at: "2026-12-04T19:00:00.000Z", provider: "codex", allowed: false, requestId: "r" }],
  };

  function stub(reply: [number, unknown]) {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/session")
        return Promise.resolve(new Response(JSON.stringify({ ok: true, login: "me", csrfToken: "t" })));
      return Promise.resolve(new Response(JSON.stringify(reply[1]), { status: reply[0] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("reads the switches, failing closed on anything but true", async () => {
    const fetchMock = stub([200, answer]);
    const privacy = await getResumeAiPrivacy("");
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/apps/resume-tailor/ai-privacy");
    expect(privacy.installed).toBe(true);
    expect(privacy.providers.map((p) => [p.id, p.privateData])).toEqual([
      ["claude", true],
      ["codex", false],
      ["ollama", false],
    ]);
    expect(privacy.history).toEqual([{ at: "2026-12-04T19:00:00.000Z", provider: "codex", allowed: false }]);
  });

  it("throws ApiError for a 404 (API not deployed yet) and an Error for a junk body", async () => {
    stub([404, { ok: false, error: "not_found" }]);
    await expect(getResumeAiPrivacy("")).rejects.toMatchObject({ status: 404, code: "not_found" });
    stub([200, { ok: true }]);
    await expect(getResumeAiPrivacy("")).rejects.toThrow("not an AI privacy answer");
  });

  it("puts exactly { allowed } with the session token", async () => {
    const fetchMock = stub([200, { ...answer, changed: true }]);
    const result = await setResumeAiPrivacy("codex", true, "");
    expect(result.changed).toBe(true);
    const [url, init] = fetchMock.mock.calls.at(-1)! as [string, RequestInit];
    expect(url).toBe("/api/apps/resume-tailor/ai-privacy/codex");
    expect(init.method).toBe("PUT");
    expect((init.headers as Record<string, string>)[TOKEN_HEADER]).toBe("t");
    expect(JSON.parse(init.body as string)).toEqual({ allowed: true });
    stub([503, { ok: false, error: "policy_not_installed" }]);
    await expect(setResumeAiPrivacy("codex", true, "")).rejects.toMatchObject({
      status: 503,
      code: "policy_not_installed",
    });
  });
});

describe("binary requests", () => {
  const base = "https://api.example";

  it("sendBinary sends the raw body with its type and the CSRF token, and retries once on a new token", async () => {
    resetSession();
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    let tokens = 0;
    let rejected = false;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith("/api/session")) {
        tokens += 1;
        return new Response(JSON.stringify({ ok: true, login: "x", csrfToken: `t${tokens}` }));
      }
      if (!rejected) {
        rejected = true;
        return new Response(JSON.stringify({ error: "csrf_token_invalid" }), { status: 403 });
      }
      return new Response(JSON.stringify({ ok: true, done: 1 }));
    });
    const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
    const res = await sendBinary<{ done: number }>(`${base}/api/apps/x/thing`, "PUT", png, "image/png", base);
    expect(res.done).toBe(1);
    const writes = calls.filter((c) => c.url.endsWith("/thing"));
    expect(writes).toHaveLength(2);
    const headers = writes[1]!.init!.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("image/png");
    expect(headers[TOKEN_HEADER]).toBe("t2");
    expect(writes[1]!.init!.body).toBe(png);
    expect(writes[1]!.init!.method).toBe("PUT");
  });

  it("getBlob returns the body as a Blob and throws ApiError with the code", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      url.endsWith("/ok")
        ? new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": "image/png" } })
        : new Response(JSON.stringify({ ok: false, error: "not_found" }), { status: 404 }),
    );
    const blob = await getBlob(`${base}/ok`);
    expect(blob.size).toBe(3);
    await expect(getBlob(`${base}/missing`)).rejects.toMatchObject({ status: 404, code: "not_found" });
  });

  it("getBlobWithHeaders keeps the headers and reads Retry-After on a 429", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      url.endsWith("/ok")
        ? new Response(new Uint8Array([1, 2]), { headers: { "X-Taken": "2026-12-10T18:00:00.000Z" } })
        : new Response(JSON.stringify({ ok: false, error: "rate_limited" }), {
            status: 429,
            headers: { "Retry-After": "12" },
          }),
    );
    const { blob, headers } = await getBlobWithHeaders(`${base}/ok`);
    expect(blob.size).toBe(2);
    expect(headers.get("X-Taken")).toBe("2026-12-10T18:00:00.000Z");
    await expect(getBlobWithHeaders(`${base}/busy`)).rejects.toMatchObject({
      status: 429,
      code: "rate_limited",
      retryAfterSec: 12,
    });
  });
});
