/**
 * Storybook only (never imported by the site): a stand-in for the Commons API
 * so stories can show loading, empty, error and success states without a
 * server. Use it from a story's `beforeEach`, which undoes it afterwards.
 * Sample data only: nothing here is real.
 */
export type MockAnswer = Response | (() => Response | Promise<Response>) | "hang" | "offline";

export interface MockRoute {
  /** Matched against the request URL's path (and query). */
  match: RegExp;
  method?: string;
  answer: MockAnswer;
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** Replaces window.fetch with the routes given; unmatched requests fail like an offline network. */
export function mockFetch(routes: MockRoute[]): () => void {
  const real = window.fetch;
  window.fetch = async (input, init) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.href);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const route = routes.find(
      (r) => r.match.test(url.pathname + url.search) && (r.method ?? "GET").toUpperCase() === method,
    );
    if (!route || route.answer === "offline") throw new TypeError("Failed to fetch (story: offline)");
    if (route.answer === "hang") return new Promise<Response>(() => {});
    return typeof route.answer === "function" ? route.answer() : route.answer.clone();
  };
  return () => {
    window.fetch = real;
  };
}

/** A small sample screenshot: a striped SVG, sized like a phone capture. */
export function sampleImage(width = 390, height = 240): Blob {
  // style-guard-allow: a fake screenshot's own pixels, not page styling.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#e8e4dc"/><rect x="16" y="16" width="${width - 32}" height="40" rx="8" fill="#1f4fbf"/><rect x="16" y="72" width="${width - 96}" height="16" rx="4" fill="#9a958c"/><rect x="16" y="100" width="${width - 160}" height="16" rx="4" fill="#9a958c"/></svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}
