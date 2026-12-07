# Consulting desk loader contract (v1)

The agreement between the **private Commons shell** (`vekbui96/commons`, `src/shell/consulting/`) and the
**`<consulting-desk>` micro-frontend** (private repo `vekbui96/consulting`). Kept **identical** in both repos
(`docs/consulting-desk-contract.md`); change it in both, in the same piece of work. The API the element calls is
in `docs/consulting-contract.md` (consulting and commons-api repos only, never in the public Commons repo).

## Where it is served

- **Private origin only:** `https://<server-pc tailnet name>:8445/consulting/`, a `tailscale serve` path handler
  on :8445 pointing at `D:\services\consulting-web` (the mirrored `dist/` of the consulting repo). Tailnet only,
  **never Funnel**, never GitHub Pages, never in the public Commons bundle.
- Loader: **`/consulting/embed/v1.js`** (stable name; re-exports the content-hashed bundle in
  `/consulting/assets/`). The host imports it with a minute cache-buster: `?t=<floor(now / 60000)>`.
- Standalone page: `/consulting/` (the same build, outside Commons; the open client is in `#client=<id>`).
- Commons writes **paths only**, resolved against `location.origin`; never a host name (the Commons repo is public).

## Mount API (`embed/v1.js` exports)

| Export                              | Shape                                                                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `mount(el, opts)`                   | Mounts `<consulting-desk>` inside `el` (replacing an earlier mount there). Returns `{ element, unmount(), setTheme(theme, forcedColors?) }`    |
| `unmount(el?)`                      | Unmounts the element in `el`, or every mounted one. Idempotent                                                                                 |
| `setTheme(theme, forcedColors?)`    | Theme hint for every mounted element                                                                                                           |
| `fetchCount({ apiBase?, signal? })` | `Promise<{ date, count, overdue, gates }>` from `GET /api/apps/consulting/badge?date=<browser date>`, without mounting. Rejects on any failure |
| `CONTRACT_VERSION`                  | `1`                                                                                                                                            |
| `TAG`                               | `"consulting-desk"`                                                                                                                            |

`opts` for `mount`:

| Option         | Default                 | Meaning                                                                                       |
| -------------- | ----------------------- | --------------------------------------------------------------------------------------------- |
| `apiBase`      | `/api/apps/consulting/` | The commons-api app, same origin                                                              |
| `sessionUrl`   | `/api/session`          | Where the element takes the CSRF token for writes (`X-Commons-Token`)                         |
| `clientId`     | none                    | Open this client's workspace (`c001-acme`, the contract's id pattern); none = home            |
| `embedded`     | `false`                 | Inside a host: the element writes no `document.title`, `location.hash` or history             |
| `theme`        | `system`                | `light`, `dark` or `system` (the host's `<html data-theme>`)                                  |
| `forcedColors` | `false`                 | Windows High Contrast is on                                                                   |
| `onError`      | none                    | A crash inside the element (it then renders nothing; the host shows its own notice and Retry) |

The element's own API requests (`/api/apps/consulting/*`, `/api/session`) go straight from the element, outside
Commons' `src/api/client.ts` rule, like the Ops and NFC tabs.

## Element

- Attributes: `api-base`, `session-url`, `client`, `embedded`, `date` (a fixed today for stories and tests only).
- Changing `client` switches the view without remounting. Changing `api-base`, `session-url` or `date` restarts it.
- Open shadow DOM; `:host` is `display: block`. Commons token values (colours, fonts, the scale) inherit through
  the shadow root; `setTheme` sets `data-theme` / `data-forced-colors` on the host element.
- Host variable: **`--consulting-sticky-top`** on the mount point = the height of the host's sticky header, so the
  client workspace's pinned header sticks just under it (default `0`).

## Events

All bubble and are composed (they cross the shadow boundary).

| Event                      | `detail`                       | When                                                                                                                                                                              |
| -------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `consulting-desk:ready`    | `{ ms }`                       | First render done                                                                                                                                                                 |
| `consulting-desk:count`    | `{ count, overdue, gates }`    | The tab badge, from `GET /badge`: on mount, on focus or visible (at most once a minute), and after every write. `count = overdue + gates` (`gates` is 0 until the workflow phase) |
| `consulting-desk:navigate` | `{ clientId }` (`null` = home) | After the element switched view (a client opened, left or switched). The host updates its route; setting `client` to the same value is a no-op                                    |
| `consulting-desk:error`    | `{ error, where }`             | A crash (`where: "render"`, also passed to `onError`) or a badge that could not be read (`where: "badge"`). Always logged to the console with the message only, never client data |

## Host side (Commons, private build only)

- Tab def `src/tabs/defs/consulting.ts`, `visibility: "private"`, `kind: "panel"`, `subroutes: true`:
  `#/tab/consulting` = home, `#/tab/consulting/<clientId>` = that client's workspace (the sub-route goes in as
  `clientId`; `consulting-desk:navigate` drives the route).
- Badge without mounting: the tab's `background` calls `fetchCount` at most every 5 minutes while the page is
  visible and stands down while the panel is mounted (the element's `count` events win). A failed count keeps the
  last badge and logs a warning.
- Commons' public build contains none of this: no tab def, no panel, no loader path (`check-dist public` fails on
  any of them).

## Token roles

The element uses only these roles from the Commons theme: `--bg`, `--surface`, `--surface-2`, `--text`,
`--text-muted`, `--line`, `--line-strong`, `--accent`, `--accent-hover`, `--accent-soft`, `--on-accent`, `--ok`,
`--ok-bg`, `--warn`, `--warn-bg`, `--danger`, `--danger-bg`, `--on-danger`, `--focus`; the scale tokens; and the
theme fonts `--font-sans`, `--font-display`, `--font-mono`.
