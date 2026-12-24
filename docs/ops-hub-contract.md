# Ops hub micro-frontend contract (v1)

The ops hub dashboard is one build (`dashboard/dist`, repo `vekbui96/ops-hub`) that runs in two places:

- **standalone** at `https://server-pc.tail0e4194.ts.net:8444/` (tailnet only);
- **embedded** in the private Commons (`:8445`) as the Ops tab.

This file is the contract between the two sides: the hub, and the Commons host (`D:\projects\commons`). Keep an
identical copy in both repos. Change it only by agreement, and bump the loader name (`v1.js` -> `v2.js`) for a
breaking change. Plan: `D:\projects\plans\2026-11-25-ops-hub-mfe-revamp.md`.

## URLs

| Site | Path | Served by | What |
| --- | --- | --- | --- |
| :8444 | `/` | `tailscale serve` -> `D:\hub\dashboard\dist` | standalone page (`index.html` mounts `<ops-hub api-base="api">`) |
| :8444 | `/api` | `tailscale serve` -> `http://127.0.0.1:8446` | action server (`action-server/server.mjs`) |
| :8445 | `/ops/` | `tailscale serve` -> `D:\hub\dashboard\dist` | the same build (phase 3) |
| :8445 | `/ops/embed/v1.js` | (same handler) | the **stable loader**: re-exports the hashed bundle `assets/ops-hub-<hash>.js` |
| :8445 | `/ops/api` | `tailscale serve` -> `http://127.0.0.1:8446` | action server, once Ve lists 8445 in `registry\actions.json` |

- Both sites are **tailnet only**, never Funnel.
- The build uses `base: './'`, so every path inside it is relative. The same `dist` works at `/`, `/ops/` and the phase-2
  preview `/next/`.
- `tailscale serve` can't set cache headers. So the host imports the loader with a minute cache-buster
  (`/ops/embed/v1.js?t=<minute>`), and the bundle's name changes with its content.
- Same origin only: no CORS headers, no cross-site requests. Commons source must not contain a `*.ts.net` host. It builds
  the URL from `location.origin`.

## Module API (`embed/v1.js`)

```ts
const m = await import(/* @vite-ignore */ new URL('/ops/embed/v1.js?t=' + minute, location.origin).href);
const handle = m.mount(el, { apiBase: '/ops/api', embedded: true, theme, forcedColors, onError });
handle.setTheme('dark', false);   // or m.setTheme(...) for every mounted element
handle.unmount();                  // or m.unmount(el); idempotent
```

| Export | Signature | Notes |
| --- | --- | --- |
| `mount` | `(el: Element, opts?: MountOptions) => MountHandle` | Creates `<ops-hub>` inside `el` and replaces an earlier mount there. Defines the element first if needed. |
| `unmount` | `(el?: Element) => void` | Removes the element mounted in `el`, or every mounted one when `el` is omitted. Safe to call twice. |
| `setTheme` | `(theme: 'light' \| 'dark' \| 'system', forcedColors?: boolean) => void` | A theme hint for every mounted element. |
| `define` | `() => void` | Defines `<ops-hub>` once. Safe to call any number of times, and with two copies of the bundle on one page. |
| `OpsHubElement` | class | The custom element, for type checks. |
| `TAG` | `'ops-hub'` | |
| `fetchCount` | `(opts?: CountOptions) => Promise<Count>` | Headless Needs-you count for a badge while the element is **not** mounted. No DOM, no timers, no session or token. One `GET data`, one `GET feedback` and one `GET work`, in parallel (no fallback to `data.json`), run through the element's own model, so it gives exactly the `{ needsYou, stale, suggestions? }` the element would emit in `ops-hub:count`. Rejects on a network error, a non-200 answer, bad JSON or an abort of `GET data`; keep the last badge then. A failed `GET feedback` (an older action server, a 503) just counts no steering suggestions (`needsYou` leaves them out and `suggestions` is 0); a failed `GET work` counts no Loops-only inbox rows. |

```ts
interface MountOptions {
  apiBase?: string;        // default 'api', resolved against document.baseURI; Commons passes '/ops/api'
  embedded?: boolean;      // Commons passes true
  view?: string;           // embedded: the view to open, as the `view` attribute below (Commons passes its sub-route)
  theme?: 'light' | 'dark' | 'system';
  forcedColors?: boolean;
  onError?: (err: unknown) => void;   // errors inside the element's own handlers never reach a React error boundary
}
interface MountHandle {
  element: OpsHubElement;
  unmount(): void;
  setTheme(theme: 'light' | 'dark' | 'system', forcedColors?: boolean): void;
}
interface CountOptions {
  apiBase?: string;        // default 'api', resolved against document.baseURI; Commons passes '/ops/api'
  signal?: AbortSignal;    // cancels the request (the promise rejects)
}
interface Count {
  needsYou: number;        // the same number as ops-hub:count: Needs you items only (steering suggestions included),
                           // never proposals, auto-approving items or due ratings
  stale: boolean;
  suggestions?: number;    // added 2026-12-23: how many of `needsYou` are steering suggestions (already included in it);
                           // missing when `stale` is true or from an older build. See "The suggestions field" below
}
```

Badge without mounting (`fetchCount`):

```ts
const { needsYou, stale, suggestions } = await m.fetchCount({ apiBase: '/ops/api' });
```

- Poll **at most every 5 minutes**, and **only while `document.visibilityState === 'visible'`**: stop on `hidden`,
  fetch once on `visible` if the last fetch is older than 5 minutes. The read endpoints (`data`, `proposals`, `feedback`)
  share one 120-per-minute limit; one `fetchCount` uses two reads.
- While the Ops tab is mounted, stop polling and use `ops-hub:count` instead (the element polls every 60 s).
- `/proposals` is not fetched: it holds only the bodies shown on row expand and does not change the count.

## The `<ops-hub>` element

Open shadow DOM. The host's CSS custom properties inherit through the shadow boundary, so the host's tokens, its
`data-theme` switch, `prefers-color-scheme` and its `@font-face` fonts apply live.

| Attribute | Meaning |
| --- | --- |
| `api-base` | Where the action server is. Default `api`, resolved against the document, always with a trailing `/`. |
| `embedded` | Inside a host. No `document.title` writes, no `location.hash` reads or writes, no history writes, no theme toggle, no PWA bits, and no fallback to `data.json` next to the page. No outer horizontal margin, padding or max-width either: the content lines up with the host's column edges (the host owns width and gutters). |
| `view` | Embedded: the view to show, one of `overview`, `needs`, `approvals`, `feedback`, `queue`, `loops`, `resolve`, `problems`, `usage`, `changes` (`feedback` added 2026-12-04, additive: an older build treats it as `overview`). Missing or anything else = `overview` (the element always opens on Overview unless told otherwise). Changing it while connected switches the view and moves focus to the view's title; it never restarts the element and fetches nothing. Standalone, the element ignores it and routes by its own hash instead (`#/` = Overview, `#/needs`, `#/queue`, …). An older build ignores it. |
| `data-theme` | Set by `setTheme`: `light` or `dark`; removed for `system`. |
| `data-forced-colors` | Set by `setTheme(…, true)`. |

Lifecycle:
- `connectedCallback` starts the data poll (60 s, **only while the page is visible**), the session retry (60 s) and the
  countdown tick (30 s).
- `disconnectedCallback` clears every timer and listener and aborts in-flight requests.
- Changing `api-base` or `embedded` while connected restarts the element. Changing `view` does not.

CSS custom property (set by the host on the element, read inside it, never defined by the element):

| Property | Meaning |
| --- | --- |
| `--ops-sticky-top` | The height of the host's sticky header (Commons sets it from a ResizeObserver on its header). The element's sidebar sticks below it (`top`, and `max-height: calc(100dvh - …)`), and the element's `scroll-margin-top` uses it so a view change scrolls clear of the header. Unset: `0px` standalone; embedded falls back to `8rem`. |

## Events

Both bubble and are `composed` (they cross the shadow boundary).

| Event | `detail` | When |
| --- | --- | --- |
| `ops-hub:count` | `{ needsYou: number, stale: boolean, suggestions?: number }` | After the first load, then whenever any of the values changes (also when only `suggestions` does). `needsYou` counts **Needs you items only**, never proposals (Ve's decision 7) and never auto-approving items (via-policy veto or merge countdowns, shown calmly under Approvals with Hold). **Steering suggestions** (from `GET feedback`, Accept / Dismiss) are decisions, so they **are** Needs you items and count. **Due ratings** (the "Rate (N)" list after Needs you) are **not** counted. **Loops inbox items** (from `GET work`, ops consolidation phase 1) are deduplicated by issue against Ops' own lists: one Ops already shows adds nothing; a Loops-only failed build, question, manual step or build stopped before the merge is a Needs-you row (counted, with a plain "Open in Loops" link); a Loops-only proposal is listed under Approvals (not counted). The tab badge is hidden at 0, with no push and no sound. |
| `ops-hub:error` | `{ error: unknown }` | A render or handler threw. The same error goes to `onError`. |
| `ops-hub:navigate` | `{ view: string }` | **Embedded only.** Ve tapped a nav item, tile or view link. The element has already switched to that view (in memory); the host updates its route (`#/tab/ops/<view>`) and may set `view` to the same value, which changes nothing. Standalone, the element writes its own hash instead and emits nothing. Never fired by a `view` attribute change. |

### The `suggestions` field (added 2026-12-23, additive to v1)

`fetchCount()` and `ops-hub:count` both carry it, with the same rules:

- `suggestions` is the number of Needs you rows of kind `suggestion` (steering suggestions). They are **already included**
  in `needsYou`, so `0 <= suggestions <= needsYou`, and `needsYou - suggestions` is what needs Ve apart from them. Never
  add the two. `needsYou`, the hub's own badge and decision 7 are unchanged.
- Both numbers come from the same rows of the same model pass, so they can't disagree. Always use the pair from one event
  or one `fetchCount`; never mix values from two.
- **Missing when `stale` is `true`** (the property is absent, not 0, `null` or `undefined`), and from an older hub build.
  A missing field means "not known": show `needsYou` as before, with no separate suggestions line. Never treat it as 0
  suggestions.
- **`0` means none of `needsYou` is a suggestion.** That includes a `fetchCount` whose `GET feedback` failed: `needsYou`
  leaves the suggestions out too, so `needsYou - suggestions` is still right.
- While mounted, a failed `GET feedback` keeps the last suggestions on screen; they stay in both numbers.
- A failed `GET data`: `fetchCount` rejects. The mounted element keeps counting from its last good data until that turns
  stale (then `stale: true`, without `suggestions`).

## What the element calls

All requests go to `<api-base>/…`, same origin, `cache: 'no-store'`.

| Request | Body / answer | Notes |
| --- | --- | --- |
| `GET healthz` | `{ ok, ready, dryRun }` | **Unauthenticated**, never audited. `ready` = the server knows the owner login and this node's name; `dryRun` = actions are validated and logged but not sent to GitHub. Commons' Ops panel uses it for its status line. |
| `GET session` | `{ ok, token, dryRun }` | No token means no buttons: rows link to GitHub instead. Refused from server-pc itself. |
| `GET data` | `data.json` | Read-only. Allowed from server-pc too. |
| `GET proposals` | `{ bodies: { "<repo>#<n>": markdown } }` | Fetched on the first row expand. Rendered escape-first. |
| `GET feedback` | `{ ok, schema: 1, available, outcomesAt, dueRatings: [{ id, project, kind, title, shippedAt, dueAt, expiresAt }] (≤ 5, oldest first), dueTotal, suggestions: [{ id, project, ts, agent, text }] (≤ 10, newest first), suggestionsTotal, summary: { shipped, workingOn, usefulThisWeek, planUse, problems } \| null }` | Read-only, polled with `data`. Allowed from server-pc too; not audited. Built from `state\outcomes.json` + `feedback.jsonl` + `state\product\<project>\focus-suggestions.jsonl`. No `outcomes.json` yet = `available: false` with empty lists, never an error. An action server without it (404) = no summary strip, no Rate rows, no suggestions. |
| `GET work` | `{ ok, schema: 1, available, generatedAt, ageMinutes, stale, loopsUrl, inbox: [{ id, kind: 'failed' \| 'review' \| 'input' \| 'deploy-uncertain', loop, repo, issue, title, url, question, since, blocking, autoApproveAt, autoStopped, options: [label] }] (≤ 100), loops: [{ name, repo, state, needsVe, current: { mode, issue, title, url, step, stepState, stepsDone, stepsTotal, startedAt, approval } \| null, lastRun: { result, endedAt } \| null }] }` | Read-only (ops consolidation phase 1), polled with `data`. Allowed from server-pc too; not audited. The action server's cleaned read of `state\work-view.json` (only these fields; issue URLs or nothing). Missing file = `available: false`, never an error. An action server without it (404) = no Loops rows and no "Now" lines. |
| `GET live-feedback` | `{ ok, schema: 1, available, truncated, total, batches: [{ batchId, where: 'outbox' \| 'processed', createdAt, submittedAt, itemCount, status: { state, reason, updatedAt, detail } \| null, items: [{ id, position, note, app, part, route, viewport: 'desktop' \| 'mobile' \| '', shot: { width, height } \| null }] (≤ 30), plans: [{ repo, number, title, url, progress: { kind: 'shipped' \| 'hold' \| 'building' \| 'failed' \| 'approved' \| 'auto' \| 'review' \| 'closed' \| 'unknown', at } }] }] (≤ 50, newest first, whole answer ≤ 1 MB) }` | Read-only (Feedback view, 2026-12-04), polled with `data`. **Private and refused from server-pc itself**; not audited; no gh call (plan progress comes from `state\work-view.json` + `state\dashboard-gh-cache.json`). Built from the Live feedback spool (`D:\services\commons-feedback`). `state` and `reason` pass through as written by the Commons loop (e.g. `rejected` + `reason: 'needs-ve'`); unknown values are shown as plain words. Missing spool = `available: false`, never an error. An action server without it (404) = the view says feedback isn't available. Notes and screenshots never go to `data.json`, dist or GitHub. |
| `GET live-feedback/<batchId>/<itemId>.png` | the PNG (`image/png`, `nosniff`, `Cache-Control: private, max-age=3600`) | Loaded as an `<img>`. Same guards as `live-feedback`; ids must match `fbb_` / `fbi_` + 16 hex and the item must list that screenshot in its `batch.json`; anything else 4xx. Own rate limit (300/min). |
| `POST approve` / `hold` / `unapprove` | `{ repo, number, via?: 'row' \| 'batch', batch? }` with `X-Hub-Token` and `Content-Type: application/json` | **One request acts on one issue.** A 403 `bad token` reloads the session once and retries once. The page never sends a note or a reason with these. |
| `POST reject` | `{ repo, number, reason: 'not-valuable' \| 'wrong-direction' \| 'later', note?, via? }` (same headers) | The public comment says the reason in words ("Rejected from the ops center: not valuable"). The `note` (≤ 500 chars) stays on server-pc (`feedback.jsonl`) and is **never** posted to GitHub. Without `reason` the server keeps the old behaviour (note appended to the comment); the page always sends one. |
| `POST rate` | `{ id, value: 'used' \| 'unnoticed' \| 'undo', note? }` (same headers) | One rating of one feature from `dueRatings` (a feature not yet rated). **No GitHub call**: one `feedback.jsonl` line. 404 unknown id, 409 already rated. |
| `POST suggestion` | `{ id, decision: 'accept' \| 'dismiss' }` (same headers) | One choice on one open steering suggestion. **Records only**: no file or GitHub change (an accepted change is applied by Claude when Ve asks). |

Action rules (hub `CLAUDE.md`, "Dashboard"; enforced by `dashboard/test/safety.test.ts`):
- No approve-all. Nothing is automatic or timed.
- **"Approve these N"** on the Ready shortlist reads the rows on screen and runs only after the in-page "Yes, approve N".
  It sends one POST per item, one after the other, with `via: 'batch'` and a batch id. If the shortlist changes before
  the Yes, nothing is approved.
- **Undo** removes `approved` within 5 minutes of the page adding it (from the row, the toast, or "Undo these N").
- **Reject** sits behind the row's More menu. Its confirm step is a one-tap reason picker that sends `reason`, plus an
  optional "Add a note" disclosure whose note stays on server-pc.
- **Text boxes** exist only in two "Add a note" disclosures: the reject reason picker and each Rate row (max 500
  characters). Notes are never sent to `approve`, `hold` or `unapprove`, and never reach GitHub.
- **Rate** (feedback): "Used it" / "Didn't notice" send one `rate` each; "Undo it" first asks an in-page one-line confirm
  ("Prepare removal? You'll confirm before anything is removed.") because it starts a revert proposal later. After a tap:
  a toast, and the row disappears.
- **Steering suggestions** in Needs you: Accept / Dismiss send one `suggestion` each and change nothing else.
- Links are `https` only. A Preview link is rendered only for `https://server-pc.tail0e4194.ts.net` on ports 8460-8464.
  The one other tailnet link is the Loops page, exactly `https://server-pc.tail0e4194.ts.net:8445/#/apps/loops-queue`
  (a constant in the page; the server's `loopsUrl` is not trusted). No button acts on a Loops inbox item yet (phase 2).

## Token roles (drift guard)

The hub's CSS, and the shared design system component files it imports into its shadow root
(`@vekbui96/design-system`, pinned tag, `ui-*` classes), use **only** these roles. Commons' `tokens.test.ts` asserts that
each exists in light and dark, and the hub's `dashboard/test/styles.test.ts` asserts that nothing else is used
(`dashboard/test/roles.ts` holds the list).

- **Colours:** `--bg`, `--surface`, `--surface-2`, `--text`, `--text-muted`, `--line`, `--line-strong`, `--accent`,
  `--accent-hover`, `--accent-soft`, `--on-accent`, `--ok`, `--ok-bg`, `--warn`, `--warn-bg`, `--danger`,
  `--danger-hover`, `--danger-bg`, `--on-danger`, `--focus`, `--shadow-raised`. Info maps to accent.
  (`--accent-hover`, `--on-accent`, `--danger-hover`, `--on-danger` and `--shadow-raised` were added 2026-12-05 for the
  shared button, chip and toast components.)
- **Scales** (the design system's `tokens.css`, the same on every site):
  - `--space-1` … `--space-24`
  - `--text-sm`, `--text-base`, `--text-md`, `--text-lg`, `--text-xl`, `--text-2xl`, `--text-display`
  - `--weight-regular`, `--weight-medium`, `--weight-semibold`; `--leading-tight`, `--leading-body`
  - `--radius-sm`, `--radius`, `--radius-lg`, `--radius-full`, `--hairline`
  - `--tap` (44px), `--gutter`
  - `--duration`, `--ease`
  - `--font-sans`, `--font-display`, `--font-mono`

Standalone, the page loads the design system's commons theme itself (`dashboard/src/page.css`: fonts, `tokens.css`,
`themes/commons.css`); embedded, the element never loads tokens and the host's apply.

Commons rules that apply inside the element:
- no nested cards;
- 44px targets;
- visible focus;
- hover only under `@media (hover: hover)`;
- tabular numbers for counts.
