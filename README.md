# Commons Front End

A personal home for small apps and utilities, made as they are needed. The
public homepage deals the visitor's apps as a few cards on a table
(`src/shell/guest/README.md`); some apps live inside Commons, others are links
to sites elsewhere.

The private site's homepage is different: a hand of cards, what is waiting, Find (`/`) and every app by
purpose at `#/all` (`src/shell/hand/README.md`). None of it is in the public bundle.

Live: https://common-v.com/ (GitHub Pages behind Cloudflare since 2026-12-12; the old
address https://vekbui96.github.io/commons/ redirects there, keeping the `#/...` route.
See `docs/custom-domain-runbook.md`.)

## Two builds, one repo

| Build                | Where                                                                     | Apps                                              | API                                                     |
| -------------------- | ------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------- |
| **Public** (default) | GitHub Pages, `/commons/`                                                 | `visibility: "public"` only; private ones cut out | `VITE_COMMONS_API` (unset for now: no backend features) |
| **Private**          | server-pc, `D:\services\commons-web\` served by `tailscale serve` on 8445 | all                                               | same origin, `/api/...`                                 |

`COMMONS_TARGET=public|private` picks the build (`build/target.ts`). The private
site is **tailnet only, never Funnel**; Ve opens it on a device with Tailscale on.
App code stays public on GitHub either way; data stays on server-pc.

How private apps stay off Pages: `src/registry/registry.ts` discovers apps with
`import.meta.glob`, and each glob carries a placeholder negative pattern. For the
public target, a small Vite plugin (`excludePrivateApps` in `build/target.ts`)
reads each `src/apps/*/manifest.ts`, and swaps the placeholder for
`!../apps/<id>/**` for every app that is not plainly `visibility: "public"`
(unknown counts as private). Vite never loads those files, so no manifest,
component or chunk of theirs is emitted. `node scripts/check-dist.mjs public`
then searches `dist/` for each private app's id, folder path and name, and fails
on any hit; CI and the Pages deploy run it. (`... private` checks the reverse.)
The public build publishes no source maps: `build/sourcemaps.ts` moves them to
`dist-maps/` (git-ignored), where the check still reads them, and the check fails
on any `.map` file or `sourceMappingURL` in `dist/`. The private build keeps its maps.
Tests always see every app, so every manifest is still validated.

Commons is two repos, like the portfolio:

| Repo                                                                 | What                                                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [`vekbui96/commons`](https://github.com/vekbui96/commons) (this one) | **Commons Front End**: Vite + React on GitHub Pages                                        |
| [`vekbui96/commons-api`](https://github.com/vekbui96/commons-api)    | **Commons API**: one Express + `node:sqlite` server that apps plug into (not deployed yet) |

Their contract (base URL, CORS, health shape, `/api/apps/<id>/`) is in
[`docs/api-contract.md`](docs/api-contract.md), kept identical in both repos.

## Architecture

```
commons/
├─ src/
│  ├─ apps/<id>/         one folder per app
│  │  ├─ manifest.ts     id, name, description, icon, kind, visibility
│  │  ├─ App.tsx         internal apps only, lazy-loaded at #/apps/<id>
│  │  └─ CLAUDE.md       internal apps only: the app's own short agent notes
│  ├─ registry/          discovers apps/*/manifest.ts, validates them
│  ├─ tabs/              homepage tabs: defs/<id>.ts, registry, validation, icons
│  ├─ shell/             homepage, app host, routes (hash router)
│  ├─ api/client.ts      the only module that calls the Commons API
│  ├─ ui/                shared component kit (AppShell, Button, Input, ...)
│  └─ styles/            design-system.ts (the shared design system's CSS), style guards
├─ src/site.ts           which build this is (public / private), from COMMONS_TARGET
├─ build/target.ts       the build switch and the private-app exclusion plugin
├─ scripts/check-dist.mjs, scripts/deploy-private.ps1
├─ docs/api-contract.md, docs/templates/app-CLAUDE.md
├─ eslint/app-boundaries.js   the wall between apps (lint rule)
├─ scripts/check-app.mjs      npm run check:app -- <id>
└─ .github/workflows/    ci.yml, deploy-pages.yml
```

- The registry uses `import.meta.glob` to find every `src/apps/*/manifest.ts`
  at build time, so the homepage needs no edits when an app is added.
- `kind` is `internal` (a route inside Commons, code-split and lazy-loaded) or
  `external` (a link out, opened in a new tab).
- `visibility` is `public` or `private`; private apps exist only in the private
  build (see above). Write it as a plain literal: the build reads it.
- Routing is hash-based so deep links work on Pages without a server fallback:
  `#/` (default tab), `#/tab/<id>`, `#/tab/<id>/<sub>` (a panel with
  `subroutes`: Ops views), `#/apps/<id>`. "← Commons" in an app
  returns to the tab it was opened from (router state; `/` otherwise).
- API calls go through `src/api/client.ts`: same origin on the private build,
  `VITE_COMMONS_API` on the public one (unset for now). `checkReachable()` /
  `useApi()` ask `/api/health` with a short timeout (cached), and `<NeedsApi>`
  shows a quiet "Connect to Tailscale to use this" when the API cannot be
  reached. Writes go through `sendJson`, which sends the CSRF token from
  `/api/session` in `X-Commons-Token`.

## Rule: mobile first, and it must look good on Windows

Not a suggestion. Every UI change is checked at **390px** and at **1440px with
Windows-style 125% scaling** (`deviceScaleFactor: 1.25`), in **light and dark**.

## Style system

One global system controls every app's look, and it is shared with the Ops
dashboard, NFC controls, the portfolio and CardLens: the design system
[`vekbui96/design-system`](https://github.com/vekbui96/design-system), installed
as `@vekbui96/design-system` and pinned to a release tag in `package.json`.
Commons uses its **commons** theme. Commons defines no tokens or component CSS
of its own; changes go into the design system (Ve's repo), then the pin moves.

- `src/styles/design-system.ts` imports the commons fonts, the shared scale
  (`tokens.css`), the commons theme and `base.css`; `src/ui/index.ts` imports
  `components.css` (every `ui-*` class).
- The homepages add a third entry point, `src/shell/cards/designSystem.ts`: the opt-in card styles,
  the `table` and `playing-card` scoped themes and Grenze.
- The theme: **primitives** (palette, font stacks, shadows) -> **semantic roles**
  (`--bg`, `--surface`, `--surface-2`, `--text`, `--text-muted`, `--line`,
  `--line-strong`, `--accent`, `--accent-hover`, `--accent-soft`, `--on-accent`,
  `--focus`, `--ok`, `--warn`, `--danger` and their `-bg` / `-hover` variants) ->
  **dark mode**, generated once for both `prefers-color-scheme` and
  `<html data-theme>`. The homepage toggle (light / dark / system) is stored in
  `localStorage`; `index.html` applies it before first paint.
- Palette: warm paper with cobalt blue as the one accent. App icon tiles may use
  one of five fixed tints (`cobalt`, `indigo`, `steel`, `slate`, `stone`) via the
  manifest's `tint`. Fonts (self-hosted, SIL OFL 1.1, in the package):
  **Newsreader** (headings), **Source Sans 3** (UI), **JetBrains Mono** (numbers),
  with metric-matched Segoe UI / Helvetica Neue fallbacks.
- `src/ui/`: thin React wrappers that put the shared classes on the markup.
  `AppShell`, `Button` (primary / secondary / danger), `Input`, `Select`, `Field`,
  `ListRow`, `Card`, `Toast` + `useToast`, `ThemeToggle`, `AppMark`. The package's
  README lists every class (chips, tabs, switch, dialog, notice, skeleton, ...).
- Guards: `src/styles/guard.test.ts` fails on colour literals or functions, font
  names, weights below 400, px above 3px, raw rem spacing, stylesheet `@import`s,
  a rule that restyles a `ui-*` class (documented exceptions in `UI_EXCEPTIONS`),
  and a `ui-*` class the package does not ship (exception: a `style-guard-allow`
  comment with a reason). It also checks the pin is a release tag, installed, and
  the latest tag (a newer tag warns locally and fails in CI).
  `src/styles/tokens.test.ts` checks WCAG AA contrast (4.5:1 text, 3:1 UI) for the
  key pairs in both modes against the pinned theme, and that the Ops and NFC
  contracts' "Token roles" cover every role the shared components use.
- Keys: Esc leaves an app (back to its tab); in the tab row, arrows / Home /
  End move between chips and Enter or Space selects. `/` is kept free for a
  future search.

### How to style a new app

1. `AppHost` already wraps your `App.tsx`: in `<AppShell>` on the private site (top bar, ~680px column), and in
   `<AppFrame>` on the public one (`src/shell/frame/`: the homepage's table with the app's card, then a calm
   sheet). The frame sets the colours, so the roles in your CSS work in both.
2. Build from `@/ui`: `Button`, `Input`, `Select`, `Field`, `ListRow`, `Card`, `Toast`.
3. Extra CSS in `src/apps/<id>/<id>.css`: layout only, with `var(--space-*)`, `var(--text-*)` and semantic roles.
4. Numbers get `className="num"`; an optional manifest `tint` colours the icon tile.
5. `npm run verify`, then look at 390px and 1440px @1.25, light and dark.

## Local development

```powershell
npm install
npm run dev       # http://localhost:5180 (proxies /api to a local Commons API on 8790)
npm run check:app -- <id>  # one app's lint + tests while working
npm run verify    # format check, typecheck, lint, tests (what CI runs)
npm run build     # public production build into dist/ (base /commons/)
npm run preview   # serve dist/ at http://localhost:4173/commons/
npm run check:dist -- public   # no private app in dist/

$env:COMMONS_TARGET = "private"; npm run build   # private build (base /), then:
Remove-Item Env:COMMONS_TARGET
npm run deploy:private   # build private + publish to D:\services\commons-web\ (server-pc only)
```

`COMMONS_TARGET=private npm run dev` shows the private site locally (all apps,
the "Private" mark), with `/api` proxied to a local Commons API on 8790.

Use PowerShell, not Git Bash, for builds: MSYS rewrites path-like env values
such as `VITE_BASE=/commons/` and breaks every asset.

The base path is configurable (`VITE_BASE`: `/commons/` by default for the public
build, `/` for a domain root, `./` for a build that works at both). The Pages
workflow reads it from the repo variable `COMMONS_BASE`; see
`docs/custom-domain-runbook.md` for the custom-domain + Cloudflare cutover.

## Component library (private)

`npm run storybook` runs the Commons Storybook (every `src/ui` component and the
reusable shell parts, light/dark, 390/1440, a11y addon). `npm run build:components`
(PowerShell) builds the "Components" library: this Storybook, each other app's
Storybook (read-only), and one composition host with a "Give feedback" button on
every story. `npm run deploy:private` publishes it at `/components/` on the private
Commons only. Details: `storybook/CLAUDE.md`.

## Adding an app

1. Create `src/apps/<id>/manifest.ts` with `export default defineApp({...})`.
   The id is kebab-case and must equal the folder name.
2. For an internal app, add `App.tsx` in the same folder with a default-exported
   component, and a short `CLAUDE.md` (15 lines or fewer) copied from
   [`docs/templates/app-CLAUDE.md`](docs/templates/app-CLAUDE.md): what the app
   does, its files, its own rules, how to test it. Add `wide: true` for a ~1100px column (diagrams, tables). For an external app, set
   `kind: "external"` and an https `url`; it needs no CLAUDE.md.
3. If it needs a backend, add `src/apps/<id>/routes.ts` in `commons-api` with
   the same id; call it here with `appApiUrl("<id>", "...")` from the client.

The registry tests check every manifest (valid fields, unique ids, https URLs,
an `App.tsx` and a CLAUDE.md for internal apps), so `npm run verify` catches
mistakes.

### Per-app CLAUDE.md

App-specific detail lives in `src/apps/<id>/CLAUDE.md`, never in the root
`CLAUDE.md`, which stays a short index plus the shared rules. This keeps an
agent's context small: it reads the root and the one app it is working on.

### The wall between apps

No source imports between apps. A file in `src/apps/<a>/` may import only from
its own folder, `src/ui`, `src/api`, `src/styles` and `src/registry/types` (for
`defineApp`); nothing outside `src/apps/` may import an app's files (the
registry's `import.meta.glob` discovery is not an import and stays allowed).
ESLint enforces this with a local rule, `commons/app-boundaries`
(`eslint/app-boundaries.js`).

A finished app is reused only as a published runtime embed: a web component at
a versioned URL such as `embed/v1.js`, loaded live. No embed exists yet; the rule
is recorded so nobody imports another app's source in the meantime.

## Visitor profiles

On the public site a guest sees only the apps the published profiles file
allows (`https://vekbui96.github.io/commons-profiles/profiles.json`, fetched at
runtime; the bundled `src/profiles/profiles.json` is the fallback). It is an
allowlist: a new public app stays hidden until it is listed. Ve edits and
publishes it from the **Profiles** tab on the private site. Tap the
avatar ("Guest") and type a first name, or open `?profile=<name>`, to see that
visitor's apps. Tailoring only, never access control; the private build ignores
it. Details: [`src/profiles/CLAUDE.md`](src/profiles/CLAUDE.md).

## Homepage tabs

The chips under the top bar come from a registry like the apps: one file per
tab, `src/tabs/defs/<id>.ts`, default-exporting `defineTab({...})`:

| Field        | Meaning                                                                                |
| ------------ | -------------------------------------------------------------------------------------- |
| `id`         | kebab-case, equal to the file name; the URL is `#/tab/<id>`                            |
| `label`      | shown on the selected chip; tooltip and accessible name otherwise                      |
| `icon`       | an inline SVG from `src/tabs/icons.tsx` (`globe`, `grid`, `lock`, ...)                 |
| `visibility` | `public` or `private` (a plain literal, the file's only `visibility:`)                 |
| `order`      | carousel position; the lowest non-link tab is the default (`#/`)                       |
| `kind`       | `apps` (`filter.appVisibility`), `link` (`url`), `page` (`app` id) or `panel` (`load`) |

- `apps` lists the apps matching its filter. `link` opens its URL like an
  external app (https in a new tab; `#/...` or a same-origin `/path` in this
  one) and is never "selected". `page` renders one internal app in the tab,
  without the app bar.
- `panel` renders a lazy shell-level view (`load: () => import(...)`), for
  views that need the registry or profiles, which apps may not import.
  `subroutes: true` opts it in to `#/tab/<id>/<sub>` (kebab-case): the view
  gets `sub` and `onSubChange` (`PanelViewProps`), so Back and bookmarks work
  inside it. Only Ops uses it (its views, `#/tab/ops/needs`).
- Today: **Public** (public apps, the only tab on Pages, the default),
  **Private** (private apps), **Ops** (the ops hub) and **Profiles** (the
  visitor-profiles editor), the last three private build only.
- Private tabs are cut out of the public bundle the same way as private apps
  (`excludePrivateTabs` in `build/target.ts`), and `check-dist` looks for their
  files (`defs/<id>.ts`) in `dist/`.
- Panel views sit inside `PanelErrorBoundary` (one broken tab never blanks the
  page). A panel can put a count on its chip with `setTabBadge(tabId, n)`
  (`src/shell/tabBadges.ts`); it is hidden at 0.

### The Ops tab

`src/tabs/defs/ops.ts` is a panel tab whose view, `src/shell/ops/OpsPanel.tsx`,
imports the ops hub's live build from `/ops/embed/v1.js?t=<minute>` on the same
origin and mounts its `<ops-hub>` element (`apiBase: "/ops/api"`, `embedded`).
The hub (`vekbui96/ops-hub`, private) builds and deploys on its own; on :8445 its
`tailscale serve` handlers serve `/ops/` and `/ops/api`. The contract is
`docs/ops-hub-contract.md` (identical in the hub repo). URLs are paths resolved
against `location.origin`, never a host: the source is public.

- States: a loading skeleton; "The ops hub isn't answering." (the import or
  `GET /ops/api/healthz` fails within about 4 s) with Retry and a link to the
  standalone page at `/ops/`; a crash state (mount throws or the element reports
  `onError`).
- The chip badge counts the hub's **Needs you** items, hidden at 0, no sound or
  push. With the tab closed, `src/shell/ops/background.ts` (the tab def's
  `background`, started at page load) calls the hub's headless `fetchCount`
  at most every 5 minutes, only while the page is visible (on visible again,
  once if the last count is over 5 minutes old). While the hub is mounted its
  `ops-hub:count` events win and the poll stops. A failed count keeps the last
  badge. The panel and the poll share one import of the loader (`hubModule.ts`).
- Theme: the element inherits the tokens through its shadow DOM; the panel also
  calls `setTheme` when `data-theme` or forced colours change.
- Dev: `COMMONS_OPS_TARGET` / `COMMONS_OPS_API_TARGET` proxy `/ops` and
  `/ops/api` (see `vite.config.ts`); unset, the tab says the hub isn't answering.
- `check-dist public` fails on `shell/ops/OpsPanel`, `/ops/embed/`, `/ops/api`,
  `shell/ops/background`, `fetchCount`, `.ts.net` or `:8444` in `dist/`;
  `check-dist private` requires all but the last two.

### NFC controls (public tags, private editor)

The `<nfc-controls>` micro-frontend lives in its own repo, `vekbui96/nfc-controls`,
and is loaded live as a versioned embed. Contract: `docs/nfc-controls-contract.md`
(identical in nfc-controls, commons-api and commons-public). Code: `src/shell/nfc/`.

- **Public runner route** `#/t/<id>?k=<key>` (public build only, and only when built
  with `VITE_NFC_GATEWAY`, the repo variable `NFC_GATEWAY`). Full screen, a thin
  "← Commons" row, the runner from `/nfc-controls/embed/v1.js` (that repo's Pages
  site, same origin). `main.tsx` starts the loader and the tag read before React
  boots. The key is taken out of the address bar into `sessionStorage`
  (`nfc.key.<id>`) and passed as a mount option only. `VITE_NFC_FALLBACK` (variable
  `NFC_FALLBACK`) is the encrypted backup copy used when the gateway is down.
  States: runner-shaped skeleton; "This tag can't be reached right now." + Try again;
  "Something went wrong." + Try again. Never Tailscale wording.
- **Private tab** "NFC controls" (`src/tabs/defs/nfc.ts`, order 35): the editor from
  `/nfc/embed/v1.js` on :8445 (`tailscale serve` `/nfc` → `D:\services\nfc-web`, set
  by the main session). It talks to `/api/apps/nfc-controls/` itself; the host checks
  reachability through `client.ts`. `#/tab/nfc?tag=<id>` opens one tag.
- `check-dist public` fails on `shell/nfc/NfcPanel`, `/nfc/embed/`,
  `/api/apps/nfc-controls` and `:8445`; the runner route and `/nfc-controls/embed/v1.js`
  must be present exactly when `VITE_NFC_GATEWAY` is set, and that gateway's exact
  origin is the only `.ts.net` text allowed. `check-dist private` requires the editor
  pieces and refuses the runner route.

## Checks

```powershell
npm run check:app -- units   # one app: eslint + vitest on src/apps/units, plus touched shared code
npm run verify               # everything (what CI runs); once before every commit
```

`check:app` lints and tests `src/apps/<id>/`, plus any files under `src/shell`,
`src/ui`, `src/registry`, `src/api` or `src/styles` changed in the working tree
(vs `HEAD`, untracked included). The registry test and the style guard always
run since they check every app. It is plain Node, so it behaves the same in
PowerShell and CI. CI always runs the full `verify`.

## Deploy

**Public (Pages):** pushing to `main` runs `deploy-pages.yml`, which verifies,
builds the public target, checks `dist/` has no private app, and publishes it.
To redeploy by hand: `gh workflow run deploy-pages.yml --repo vekbui96/commons`.

**Private (server-pc):** from PowerShell on server-pc,
`$env:VITE_PUBLIC_SITE='https://common-v.com/'; npm run deploy:private; Remove-Item Env:VITE_PUBLIC_SITE`
(`scripts/deploy-private.ps1`; the variable makes the Profiles editor hand out
links on the domain; without it they point at github.io, which still redirects). It builds with `COMMONS_TARGET=private`, checks
`dist/` holds the private apps and loads assets from `/`, then mirrors `dist/`
into `D:\services\commons-web\`, replacing that folder's contents only. Never
from Git Bash. It does not touch `tailscale serve`: the Commons API side owns the
8445 handlers (`/` static from that folder, `/api` to `127.0.0.1:8790`).
**The private site is tailnet only. Never put it behind Funnel.**
