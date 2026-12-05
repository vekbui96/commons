import { describe, expect, it, vi } from "vitest";
import { ApiError, createClient, describeError, TOKEN_HEADER, type Progress } from "./client.ts";

const item = {
  note: "Sample note.",
  area: { app: "commons", part: "component: Button (ui-button--primary)" },
  route: "/components/?path=/story/commons_ui-button--primary",
  viewport: "desktop" as const,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function fakeApi(fail?: { path: RegExp; times: number; status: number; error: string }) {
  const calls: { method: string; url: string; token: string | null; body: unknown }[] = [];
  let failures = fail?.times ?? 0;
  let session = 0;
  const doFetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    const method = init.method ?? "GET";
    calls.push({ method, url, token: headers.get(TOKEN_HEADER), body: init.body });
    if (url === "/api/session") return json({ ok: true, login: "sample", csrfToken: `token-${++session}` });
    if (fail && failures > 0 && fail.path.test(url)) {
      failures--;
      return json({ error: fail.error }, fail.status);
    }
    if (url.endsWith("/batches")) return json({ batch: { id: "b1", status: "draft", items: [] } });
    if (url.endsWith("/items")) return json({ item: { id: "i1" } });
    if (url.endsWith("/screenshot")) return json({ item: { id: "i1" } });
    if (url.endsWith("/submit"))
      return json({ batch: { id: "b1", status: "submitted", items: [{ id: "i1" }] } });
    return json({ error: "not_found" }, 404);
  });
  return { calls, doFetch: doFetch as unknown as typeof fetch };
}

describe("feedback client", () => {
  it("creates a batch, adds the item and its PNG, and submits, all with the CSRF token", async () => {
    const api = fakeApi();
    const batch = await createClient(api.doFetch).sendFeedback(
      item,
      new Blob(["png"], { type: "image/png" }),
    );
    expect(batch.status).toBe("submitted");
    expect(api.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET /api/session",
      "POST /api/apps/feedback/batches",
      "POST /api/apps/feedback/batches/b1/items",
      "PUT /api/apps/feedback/batches/b1/items/i1/screenshot",
      "POST /api/apps/feedback/batches/b1/submit",
    ]);
    expect(api.calls.slice(1).every((c) => c.token === "token-1")).toBe(true);
    expect(JSON.parse(String(api.calls[2]!.body))).toEqual(item);
  });

  it("sends no screenshot when there is none", async () => {
    const api = fakeApi();
    await createClient(api.doFetch).sendFeedback(item, null);
    expect(api.calls.some((c) => c.url.endsWith("/screenshot"))).toBe(false);
  });

  it("retries once with a fresh token after an API restart", async () => {
    const api = fakeApi({ path: /\/batches$/, times: 1, status: 403, error: "csrf_token_invalid" });
    await createClient(api.doFetch).sendFeedback(item, null);
    const creates = api.calls.filter((c) => c.url.endsWith("/batches"));
    expect(creates.map((c) => c.token)).toEqual(["token-1", "token-2"]);
  });

  it("carries on from where a failed send stopped (no second batch or item)", async () => {
    const api = fakeApi({ path: /\/submit$/, times: 1, status: 503, error: "spool_not_ready" });
    const client = createClient(api.doFetch);
    const progress: Progress = {};
    await expect(client.sendFeedback(item, null, progress)).rejects.toBeInstanceOf(ApiError);
    expect(progress).toEqual({ batchId: "b1", itemId: "i1" });
    await client.sendFeedback(item, null, progress);
    expect(api.calls.filter((c) => c.url.endsWith("/batches"))).toHaveLength(1);
    expect(api.calls.filter((c) => c.url.endsWith("/items"))).toHaveLength(1);
  });

  it("says what went wrong in plain words", () => {
    expect(describeError(new ApiError(503, "spool_not_ready"))).toMatch(/isn't set up/);
    expect(describeError(new ApiError(403, "not_owner"))).toMatch(/private site from your tailnet/);
    expect(describeError(new TypeError("Failed to fetch"))).toMatch(/Can't reach/);
  });
});
