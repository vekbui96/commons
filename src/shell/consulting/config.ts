/**
 * Where the consulting desk micro-frontend lives on the private site
 * (docs/consulting-desk-contract.md).
 *
 * Paths only, always resolved against `location.origin`: the source is public,
 * so no host name is ever written here. On the private Commons (:8445) these
 * paths are served by the consulting repo's own `tailscale serve` handler.
 */

/** The tab's id (src/tabs/defs/consulting.ts). The panel reports its badge under it. */
export const CONSULTING_TAB_ID = "consulting";

/** The desk's standalone page, the same build at a path on this origin. */
export const CONSULTING_PAGE_PATH = "/consulting/";

/** The stable loader (re-exports the hashed bundle). */
export const CONSULTING_LOADER_PATH = "/consulting/embed/v1.js";

/** The commons-api app the element calls, passed as `apiBase`. */
export const CONSULTING_API_BASE = "/api/apps/consulting/";

/** Where the element takes its CSRF token. */
export const CONSULTING_SESSION_URL = "/api/session";

/** Loading the loader must finish within this. */
export const CONSULTING_TIMEOUT_MS = 6000;

function origin(): string {
  return window.location.origin;
}

/** The loader URL with a minute cache-buster (`tailscale serve` sends no cache headers). */
export function loaderUrl(now: number = Date.now(), base: string = origin()): string {
  return new URL(`${CONSULTING_LOADER_PATH}?t=${Math.floor(now / 60000)}`, base).href;
}

export function standaloneUrl(base: string = origin()): string {
  return new URL(CONSULTING_PAGE_PATH, base).href;
}
