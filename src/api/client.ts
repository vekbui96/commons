/**
 * The only place the front end talks to the Commons API
 * (vekbui96/commons-api). The contract is docs/api-contract.md, kept identical
 * in both repos.
 *
 * Base URL:
 *   - Private build (tailnet-only, COMMONS_TARGET=private): the same origin, so
 *     calls go to /api/... on the host that served the page.
 *   - Public build (GitHub Pages): VITE_COMMONS_API at build time. Unset (today)
 *     means there is no backend: hasApi() is false and backend features stay hidden.
 *
 * Reachability: having a base is not the same as reaching it (the private API
 * answers only on the tailnet). Use checkReachable() / useApi() and show a quiet
 * "connect to Tailscale" state when it is unreachable, never an error.
 */
import { SITE_TARGET, type SiteTarget } from "@/site";

/** GET /api/health response. */
export interface HealthResponse {
  ok: boolean;
  service: "commons";
  db: "ok" | "error";
  schemaVersion: number | null;
  apps: string[];
  /** Each reporting app's health signal, keyed by app id (additive; older APIs omit it). */
  appHealth?: Record<string, AppHealthSignal>;
  /** How many apps have `alert: true` (additive; older APIs omit it). */
  appAlerts?: number;
}

/** One app's entry in GET /api/health `appHealth` (docs/api-contract.md). */
export interface AppHealthSignal {
  status: "ok" | "starting" | "degraded" | "down" | "misconfigured" | "disabled";
  alert: boolean;
  detail: string | null;
  since: string | null;
}

export class ApiUnavailableError extends Error {
  constructor() {
    super("Commons API is not configured (VITE_COMMONS_API is unset)");
    this.name = "ApiUnavailableError";
  }
}

/** Normalises a configured base URL: trimmed, no trailing slash, null when empty. */
export function normaliseBase(raw: string | undefined): string | null {
  const value = raw?.trim().replace(/\/+$/, "");
  return value ? value : null;
}

/**
 * The API base for a build. The private build defaults to "" (same origin, so
 * URLs are /api/...); the public build has a backend only when one is configured.
 */
export function resolveApiBase(target: SiteTarget, configured: string | undefined): string | null {
  const base = normaliseBase(configured);
  if (base !== null) return base;
  return target === "private" ? "" : null;
}

export const API_BASE: string | null = resolveApiBase(SITE_TARGET, import.meta.env.VITE_COMMONS_API);

export function hasApi(base: string | null = API_BASE): boolean {
  return base !== null;
}

function requireBase(base: string | null): string {
  if (base === null) throw new ApiUnavailableError();
  return base;
}

/** URL of a core endpoint, e.g. apiUrl("/api/health"). */
export function apiUrl(path: string, base: string | null = API_BASE): string {
  return `${requireBase(base)}${path.startsWith("/") ? path : `/${path}`}`;
}

/** URL under an app's prefix: /api/apps/<id>/<path>. */
export function appApiUrl(id: string, path = "", base: string | null = API_BASE): string {
  const rest = path.replace(/^\/+/, "");
  return apiUrl(`/api/apps/${encodeURIComponent(id)}/${rest}`, base);
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    url: string,
    /** The parsed JSON error body, when there was one (e.g. `problems`, `reason`, `revision`). */
    readonly body: Record<string, unknown> = {},
    /** Seconds from a `Retry-After` header (429), when it sent one. */
    readonly retryAfterSec: number | null = null,
  ) {
    super(`${status}${code ? ` ${code}` : ""} for ${url}`);
    this.name = "ApiError";
  }
}

async function errorBody(res: Response): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await res.json();
    return typeof body === "object" && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await errorBody(res);
    const retryAfter = Number.parseInt(res.headers.get("Retry-After") ?? "", 10);
    throw new ApiError(
      res.status,
      typeof body.error === "string" ? body.error : undefined,
      url,
      body,
      Number.isFinite(retryAfter) && retryAfter >= 0 ? retryAfter : null,
    );
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** How long a health check may take before the API counts as unreachable. */
export const HEALTH_TIMEOUT_MS = 3000;

export interface HealthOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** GET /api/health, aborted after a short timeout. */
export async function getHealth(
  base: string | null = API_BASE,
  { timeoutMs = HEALTH_TIMEOUT_MS, signal }: HealthOptions = {},
): Promise<HealthResponse> {
  const url = apiUrl("/api/health", base);
  // Hand-rolled rather than AbortSignal.any/timeout so older phone browsers work.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    return await requestJson<HealthResponse>(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/** Reachability results are reused for this long. */
export const REACHABILITY_TTL_MS = 30_000;

const reachability = new Map<string, { at: number; result: Promise<boolean> }>();

/**
 * Whether the API answers /api/health (any answer from it with `ok: true`).
 * Cached per base for REACHABILITY_TTL_MS so many components can ask at once.
 * Never throws: a timeout, network error, CORS failure or 503 is `false`.
 */
export function checkReachable(base: string | null = API_BASE, now: number = Date.now()): Promise<boolean> {
  if (base === null) return Promise.resolve(false);
  const hit = reachability.get(base);
  if (hit && now - hit.at < REACHABILITY_TTL_MS) return hit.result;
  const result = getHealth(base).then(
    (health) => health.ok === true,
    () => false,
  );
  reachability.set(base, { at: now, result });
  return result;
}

/** Forget cached reachability (tests, or a "try again" button). */
export function resetReachability(): void {
  reachability.clear();
}

/** GET /api/session: who you are on the tailnet, plus the CSRF token for writes. */
export interface SessionResponse {
  ok: true;
  /** Your Tailscale login, from `tailscale serve`. */
  login: string;
  /** Per-boot token; send it as TOKEN_HEADER on every write. */
  csrfToken: string;
}

/** The header writes carry the CSRF token in (docs/api-contract.md). */
export const TOKEN_HEADER = "X-Commons-Token";

let sessionCache: Promise<SessionResponse> | null = null;

/** GET /api/session, cached for the page's life (the token lasts until the API restarts). */
export function getSession(base: string | null = API_BASE, { fresh = false } = {}): Promise<SessionResponse> {
  if (fresh || sessionCache === null) {
    const request = requestJson<SessionResponse>(apiUrl("/api/session", base), { cache: "no-store" });
    // A failed session is not cached, so the next call asks again.
    request.catch(() => {
      if (sessionCache === request) sessionCache = null;
    });
    sessionCache = request;
  }
  return sessionCache;
}

/** Forget the cached session (tests). */
export function resetSession(): void {
  sessionCache = null;
}

/** GET JSON from the API (an app endpoint built with appApiUrl, for example). */
export function getJson<T>(url: string): Promise<T> {
  return requestJson<T>(url, { cache: "no-store" });
}

/**
 * A write (POST/PUT/PATCH/DELETE) with the CSRF token from /api/session. If the
 * API restarted (new token), it fetches a fresh session and retries once.
 */
export async function sendJson<T>(
  url: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown,
  base: string | null = API_BASE,
  /** Extra request headers (an endpoint's own guard header, for example). */
  extraHeaders: Record<string, string> = {},
): Promise<T> {
  return withToken(base, (csrfToken) =>
    requestJson<T>(url, {
      method,
      headers: {
        ...extraHeaders,
        [TOKEN_HEADER]: csrfToken,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

/** Runs a write with the CSRF token; after an API restart (new token) it fetches a fresh one and retries once. */
async function withToken<T>(base: string | null, send: (csrfToken: string) => Promise<T>): Promise<T> {
  try {
    return await send((await getSession(base)).csrfToken);
  } catch (err) {
    if (err instanceof ApiError && err.code === "csrf_token_invalid") {
      return send((await getSession(base, { fresh: true })).csrfToken);
    }
    throw err;
  }
}

/**
 * A write whose body is raw bytes (an image, say) rather than JSON, with the
 * CSRF token like sendJson. The answer is still JSON.
 */
export function sendBinary<T>(
  url: string,
  method: "POST" | "PUT",
  body: Blob,
  contentType: string,
  base: string | null = API_BASE,
): Promise<T> {
  return withToken(base, (csrfToken) =>
    requestJson<T>(url, {
      method,
      headers: { [TOKEN_HEADER]: csrfToken, "Content-Type": contentType },
      body,
    }),
  );
}

/** GET a binary answer (an image, say) as a Blob. Errors come back as ApiError, like getJson. */
export async function getBlob(url: string): Promise<Blob> {
  return (await getBlobWithHeaders(url)).blob;
}

/**
 * GET a binary answer with its response headers (a snapshot's taken-at time, say).
 * Errors come back as ApiError like getJson, with `retryAfterSec` on a 429.
 */
export async function getBlobWithHeaders(url: string): Promise<{ blob: Blob; headers: Headers }> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    const body = await errorBody(res);
    const retryAfter = Number.parseInt(res.headers.get("Retry-After") ?? "", 10);
    throw new ApiError(
      res.status,
      typeof body.error === "string" ? body.error : undefined,
      url,
      body,
      Number.isFinite(retryAfter) && retryAfter >= 0 ? retryAfter : null,
    );
  }
  return { blob: await res.blob(), headers: res.headers };
}

/**
 * GET /api/apps/loops/view (docs/api-contract.md, `loops`): the ops hub's work
 * view (private build only). Four answers:
 *   - 200 with the view (schema 1, plus the API's `stale` flag): `{ missing: false, body }`;
 *     the caller validates `body` (it stays `unknown` here).
 *   - 200 `{ schema: 1, missing: true }` (the hub hasn't written it yet): `{ missing: true }`.
 *   - 503 `view_not_ready` (exists, unreadable right now; keep the last view and retry)
 *     and 502 `view_invalid`: thrown as ApiError with that code.
 */
export type LoopsViewResult = { missing: true } | { missing: false; body: unknown };

export async function getLoopsView(base: string | null = API_BASE): Promise<LoopsViewResult> {
  const body = await getJson<unknown>(appApiUrl("loops", "view", base));
  if (typeof body === "object" && body !== null && (body as { missing?: unknown }).missing === true) {
    return { missing: true };
  }
  return { missing: false, body };
}

/** The guard header loop actions carry (docs/api-contract.md, `loops`). */
export const ACTION_HEADER = "X-Commons-Action";

export interface LoopsActionRequest {
  inboxId: string;
  action: string;
  /** Only for approve-note and answer; at most 2000 characters. */
  text?: string;
}

/**
 * POST /api/apps/loops/actions: asks the hub to apply one inbox option. The API
 * answers 202 `{ requestId }`; the hub applies it later (see getLoopsActionStatus).
 * Same origin only. Errors come back as ApiError with the contract's code
 * (403 `action_header_required`, 409 `not_offered`, 429 `rate_limited` with
 * retryAfterSec, 503 `inbox_unavailable`, 400 `text_*`, plus identity/CSRF).
 */
export async function postLoopsAction(
  request: LoopsActionRequest,
  base: string | null = API_BASE,
): Promise<{ requestId: string }> {
  const body = await sendJson<unknown>(appApiUrl("loops", "actions", base), "POST", request, base, {
    [ACTION_HEADER]: "1",
  });
  const requestId =
    typeof body === "object" && body !== null ? (body as { requestId?: unknown }).requestId : undefined;
  if (typeof requestId !== "string" || requestId === "") throw new Error("no requestId in the answer");
  return { requestId };
}

export type LoopsActionState = "pending" | "applied" | "rejected";

/**
 * GET /api/apps/loops/actions/<requestId>: where a request stands. No result
 * file yet, or an unknown state, reads as pending; a null detail as "".
 */
export async function getLoopsActionStatus(
  requestId: string,
  base: string | null = API_BASE,
): Promise<{ status: LoopsActionState; detail: string }> {
  const body = await getJson<unknown>(appApiUrl("loops", `actions/${encodeURIComponent(requestId)}`, base));
  const o = typeof body === "object" && body !== null ? (body as { status?: unknown; detail?: unknown }) : {};
  const status = o.status === "applied" || o.status === "rejected" ? o.status : "pending";
  return { status, detail: typeof o.detail === "string" ? o.detail : "" };
}

/** One provider in the resume tailor's GET ai-privacy answer (docs/api-contract.md, "AI privacy"). */
export interface AiPrivacyProvider {
  id: string;
  label: string;
  /** The switch: may private resume data go to this provider. Anything but `true` reads as off. */
  privateData: boolean;
  /** No switch (Claude: always allowed). */
  fixed: boolean;
  /** Turned on in the runner at all (an install setting, not this switch). */
  enabled: boolean;
}

export interface AiPrivacyChange {
  at: string;
  provider: string;
  allowed: boolean;
}

export interface AiPrivacy {
  /** false: the runner install hasn't created the switch yet (PUT answers 503 policy_not_installed). */
  installed: boolean;
  providers: AiPrivacyProvider[];
  updatedAt: string | null;
  /** The last changes, newest first. */
  history: AiPrivacyChange[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/**
 * Normalises an AI privacy answer, failing closed: a switch is on only when
 * the API says exactly `true`. Throws when the shape isn't usable at all.
 */
export function parseAiPrivacy(body: unknown): AiPrivacy {
  if (!isObject(body) || !Array.isArray(body.providers)) throw new Error("not an AI privacy answer");
  const providers = body.providers.filter(isObject).flatMap((p): AiPrivacyProvider[] =>
    typeof p.id === "string" && p.id
      ? [
          {
            id: p.id,
            label: typeof p.label === "string" && p.label ? p.label : p.id,
            privateData: p.privateData === true,
            fixed: p.fixed === true,
            enabled: p.enabled === true,
          },
        ]
      : [],
  );
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter(isObject)
    .flatMap((h): AiPrivacyChange[] =>
      typeof h.at === "string" && typeof h.provider === "string" && typeof h.allowed === "boolean"
        ? [{ at: h.at, provider: h.provider, allowed: h.allowed }]
        : [],
    );
  return {
    installed: body.installed === true,
    providers,
    updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : null,
    history,
  };
}

/** GET ai-privacy under the resume tailor's app prefix: each provider's private-data switch (private origin, owner only). */
export async function getResumeAiPrivacy(base: string | null = API_BASE): Promise<AiPrivacy> {
  return parseAiPrivacy(await getJson<unknown>(appApiUrl("resume-tailor", "ai-privacy", base)));
}

/**
 * PUT ai-privacy/<provider> under the resume tailor's app prefix, `{ allowed }` (CSRF token, audited).
 * Errors come back as ApiError: 404 `not_found`, 409 `provider_fixed`,
 * 503 `policy_not_installed`, 500 `policy_write_failed`, 400 `bad_request`.
 */
export async function setResumeAiPrivacy(
  provider: string,
  allowed: boolean,
  base: string | null = API_BASE,
): Promise<AiPrivacy & { changed: boolean }> {
  const body = await sendJson<unknown>(
    appApiUrl("resume-tailor", `ai-privacy/${encodeURIComponent(provider)}`, base),
    "PUT",
    { allowed },
    base,
  );
  return { ...parseAiPrivacy(body), changed: isObject(body) && body.changed === true };
}
