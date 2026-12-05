/**
 * The feedback inbox calls the addon makes, on the same origin as the private
 * Commons (it is served under it at /components/). The same protocol as the
 * Live feedback client (src/api/client.ts + src/shell/feedback/api.ts): the
 * CSRF token from /api/session in X-Commons-Token on every write, one retry
 * with a fresh token after an API restart. Kept separate because the
 * Storybook manager is bundled outside Vite (no `@/` paths, no import.meta.env).
 */
import type { ItemInput } from "./payload.ts";

export const TOKEN_HEADER = "X-Commons-Token";
const SESSION = "/api/session";
const FEEDBACK = "/api/apps/feedback/";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(`${status}${code ? ` ${code}` : ""}`);
    this.name = "ApiError";
  }
}

export interface Batch {
  id: string;
  status: "draft" | "submitted";
  items: { id: string }[];
}

type Fetch = typeof fetch;

async function request<T>(doFetch: Fetch, url: string, init: RequestInit = {}): Promise<T> {
  const res = await doFetch(url, {
    cache: "no-store",
    ...init,
    headers: { Accept: "application/json", ...init.headers },
  });
  if (!res.ok) {
    let code: string | undefined;
    try {
      const body = (await res.json()) as { error?: unknown };
      code = typeof body.error === "string" ? body.error : undefined;
    } catch {
      code = undefined;
    }
    throw new ApiError(res.status, code);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Where a send got to, so a retry after a failure carries on instead of starting over. */
export interface Progress {
  batchId?: string;
  itemId?: string;
  screenshot?: boolean;
}

export function createClient(doFetch: Fetch = (...args) => fetch(...args)) {
  let token: Promise<string> | null = null;

  function session(fresh = false): Promise<string> {
    if (fresh || !token) {
      const next = request<{ csrfToken: string }>(doFetch, SESSION).then((s) => s.csrfToken);
      next.catch(() => {
        if (token === next) token = null;
      });
      token = next;
    }
    return token;
  }

  async function write<T>(path: string, method: string, body?: unknown, contentType?: string): Promise<T> {
    const send = async (csrf: string) =>
      request<T>(doFetch, FEEDBACK + path, {
        method,
        headers: {
          [TOKEN_HEADER]: csrf,
          ...(body === undefined ? {} : { "Content-Type": contentType ?? "application/json" }),
        },
        body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body),
      });
    try {
      return await send(await session());
    } catch (err) {
      if (err instanceof ApiError && err.code === "csrf_token_invalid") return send(await session(true));
      throw err;
    }
  }

  const enc = encodeURIComponent;

  /**
   * A new feedback batch with this one item (and its screenshot), submitted.
   * `progress` is updated as each step lands; pass the same object to retry.
   */
  async function sendFeedback(item: ItemInput, png: Blob | null, progress: Progress = {}): Promise<Batch> {
    if (!progress.batchId) {
      progress.batchId = (await write<{ batch: Batch }>("batches", "POST", {})).batch.id;
    }
    const batch = enc(progress.batchId);
    if (!progress.itemId) {
      progress.itemId = (
        await write<{ item: { id: string } }>(`batches/${batch}/items`, "POST", item)
      ).item.id;
    }
    if (png && !progress.screenshot) {
      await write(`batches/${batch}/items/${enc(progress.itemId)}/screenshot`, "PUT", png, "image/png");
      progress.screenshot = true;
    }
    return (await write<{ batch: Batch }>(`batches/${batch}/submit`, "POST")).batch;
  }

  return { sendFeedback, session };
}

/** A short, plain sentence for an error (the Live feedback wording). */
export function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case "spool_not_ready":
        return "The feedback inbox isn't set up on the server yet. Try again later.";
      case "too_many_drafts":
        return "There are already 20 open feedback drafts. Submit or delete one in Commons first.";
      case "not_png":
      case "bad_dimensions":
      case "input_too_large":
        return "That screenshot is too large. Send it without one.";
      default:
        if (err.status === 401 || err.status === 403)
          return "Feedback works only on the private site from your tailnet.";
        return `The server said no (${err.status}${err.code ? ` ${err.code}` : ""}).`;
    }
  }
  return "Can't reach the Commons API. Check you're on the tailnet.";
}
