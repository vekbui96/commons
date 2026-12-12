# CLAUDE.md

Commons Front End: a personal home for Ve's small apps and utilities. The backend
is a separate repo, **Commons API** (`vekbui96/commons-api`,
`D:\projects\commons-api`).

**One repo, two builds** (`COMMONS_TARGET`, see `build/target.ts`):

- **Public** (default): GitHub Pages at the custom domain **https://common-v.com/**
  (apex, Cloudflare in front, since 2026-12-12; https://vekbui96.github.io/commons/
  301s there and keeps the hash). Built with repo variable `COMMONS_BASE=./`
  (relative assets; the code default is still `/commons/`). Only
  `visibility: "public"` apps; private apps are cut out of the bundle, not just hidden.
  Written NFC tag links and `DEFAULT_PUBLIC_SITE` stay on github.io on purpose.
- **Private**: every app, base `/`, the API on the same origin under `/api`.
  Served from `D:\services\commons-web\` on server-pc by `tailscale serve` on
  port 8445, **tailnet only, never Funnel**.

This file is a short index plus the rules every app shares. **App-specific
detail never goes here.** It goes in that app's own CLAUDE.md.

## Index

- `README.md`: architecture, style system, adding an app, local dev.
- `docs/api-contract.md`: the contract with the API (identical in both repos).
- `docs/ops-hub-contract.md`: the contract with the ops hub micro-frontend (Ops tab; identical in `D:\hub`).
- `docs/consulting-desk-contract.md`: the Consulting tab (private, `src/shell/consulting/`) and the `<consulting-desk>` micro-frontend (identical in `vekbui96/consulting`, a private repo; the API contract lives there and in commons-api, never here). The innovation loop never touches it.
- `docs/nfc-controls-contract.md`: NFC controls (public tag runner route, private editor tab; identical in nfc-controls, commons-api, commons-public).
- `docs/custom-domain-runbook.md`: moving the public site to a custom domain behind Cloudflare
  (done 2026-12-12: the site is at the apex `common-v.com`, the gateway at `tags.common-v.com`): the repo variables `COMMONS_BASE`, `NFC_LOADER`, `NFC_GATEWAY`, the cutover, the rollback.
- `src/apps/<id>/CLAUDE.md`: one per internal app (what it does, files, its rules,
  how to test it). Read the one for the app you are changing.
- `docs/templates/app-CLAUDE.md`: the template for a new app's CLAUDE.md.
- `src/tabs/CLAUDE.md`: the homepage tabs (the chips under the top bar).
- `src/shell/feedback/CLAUDE.md`: Live feedback (private build only: header button, toolbar, screenshots, review form).
- `storybook/CLAUDE.md`: the private component library ("Components" at `/components/`: Storybooks per app,
  the composition host, the "Give feedback" addon). Every `src/ui` component needs a story (a test checks).
- `src/profiles/CLAUDE.md`: visitor profiles (public build: which public apps a guest or a named visitor sees, from the published `commons-profiles` file; private build: the Profiles tab editor). Tailoring, never access control.

## Rules

- Stack matches CardLens: TypeScript, Vite + React, Vitest.
- **Adding an app = a folder + a manifest.** `src/apps/<id>/manifest.ts`
  (+ `App.tsx` and a CLAUDE.md if internal). Never hand-edit a list of apps; the
  registry discovers them.
- **Every internal app has its own short CLAUDE.md** in its folder (15 lines or
  fewer, from the template). External-link apps (manifest only) don't need one.
  A registry test enforces it.
- **The wall between apps.** No source imports between apps. An app imports only
  from its own folder, `src/ui`, `src/api`, `src/styles` and `src/registry/types`
  (for `defineApp`). Nothing outside `src/apps/` imports an app's files; the
  registry finds them with `import.meta.glob`. A finished app is reused only as a
  published runtime embed (a web component at a versioned URL such as
  `embed/v1.js`, loaded live). That embed does not exist yet; the rule stands
  anyway. ESLint enforces it (`commons/app-boundaries`, `eslint/app-boundaries.js`).
- **Adding a homepage tab = one file.** `src/tabs/defs/<id>.ts` with
  `defineTab({...})`: kind `apps` (apps by visibility), `link` (a URL), `page`
  (one internal app in the tab) or `panel` (a lazy shell-level view, e.g. Profiles
  or Ops). Panel views sit inside `PanelErrorBoundary`; a panel may report a chip
  count with `setTabBadge` (`src/shell/tabBadges.ts`, hidden at 0).
  Private tabs are cut from the public bundle like private apps. Routes:
  `#/` (default tab), `#/tab/<id>`, `#/tab/<id>/<sub>` (opt-in `subroutes` panels
  only: Ops views), `#/apps/<id>`.
- **All API calls go through `src/api/client.ts`**. Private build: same origin
  (`/api/...`). Public build: `VITE_COMMONS_API`, unset (no backend, `hasApi()`
  false) until Ve asks for optional private features there. No `fetch` to the API
  anywhere else. Writes use `sendJson` (CSRF token from `/api/session`).
- **The Ops tab** (private, `src/shell/ops/`) is the ops hub, not a Commons app:
  it imports the hub's live build from `/ops/embed/v1.js` on the same origin and
  mounts `<ops-hub>`. The hub's own requests go to `/ops/api` (its action server),
  outside the `client.ts` rule. Contract: `docs/ops-hub-contract.md`, identical in
  `D:\hub\docs\` (change it only by agreement with the hub). URLs come from
  `location.origin`, never a host. `/ops` is served by the hub's `tailscale serve`
  handlers on :8445; the Commons deploy never touches them. Its chip badge also
  works with the tab closed: the tab's `background` (`src/shell/ops/background.ts`,
  started by `src/shell/tabBackgrounds.ts`) calls the hub's `fetchCount` at most
  every 5 min while the page is visible, and stands down while the panel is mounted.
  Views are deep links, `#/tab/ops/<view>`: the panel passes the sub-route as `view`,
  turns `ops-hub:navigate` into a route change, and sets `--ops-sticky-top` to the
  Commons header's height (ResizeObserver).
  Background work is for private tabs only (`validate.ts`).
- **NFC controls** (`src/shell/nfc/`) is the `<nfc-controls>` micro-frontend from
  `vekbui96/nfc-controls`, never Commons source. Contract: `docs/nfc-controls-contract.md`,
  identical in nfc-controls, commons-api and commons-public (commons-backend writes it;
  copy it byte for byte). Public build: the `#/t/<id>?k=<key>` runner route, only when
  `VITE_NFC_GATEWAY` is set; it loads `/nfc-controls/embed/v1.js` (same Pages origin, or the full URL in `VITE_NFC_LOADER` on a custom domain) and
  talks to the public gateway. The key leaves the address bar at once (sessionStorage,
  mount option only; never logged). Private build: the "NFC controls" tab, loading
  `/nfc/embed/v1.js` (`tailscale serve` `/nfc`); its own requests to
  `/api/apps/nfc-controls/` are outside the `client.ts` rule, like Ops. `private` paths
  live only in `privateConfig.ts`. The gateway's exact origin is the one tailnet name
  allowed in the public bundle (a build variable, never in `src/`; check-dist enforces).
- **Reachable is not configured.** The API answers only on the tailnet. Wrap API
  features in `<NeedsApi>` (or `useApi()`: `checking | reachable | unreachable`);
  unreachable shows a quiet "Connect to Tailscale to use this", never an error.
- **Contract changes go in both repos.** Edit `docs/api-contract.md` here and in
  `D:\projects\commons-api\docs\api-contract.md` together.
- **This page is public.** No tailnet hostnames (`*.ts.net`), the ops dashboard,
  LAN addresses or secrets anywhere in `src/`. A registry test enforces the host
  rule. `VITE_` values end up in the public bundle.
- **`visibility: "private"` apps and tabs exist only in the private build.** Write it as a
  plain literal in the manifest (the build reads it; a test checks). The public
  build swaps the registry glob's placeholder for negative patterns, so no private
  manifest, component or chunk reaches Pages (tabs: the same, for
  `src/tabs/defs/`); `node scripts/check-dist.mjs public` (CI and the Pages
  deploy run it) fails if a private app or tab is in `dist/`.
  App code is still public on GitHub: data stays on server-pc, never in source.
- The private site says "Private": the homepage avatar (`src/shell/SiteAvatar.tsx`,
  "Guest" on the public site) and `SiteMark` in each app's top bar. Keep both.
- **Mobile first; must look good on Windows.** This is a rule, not a
  suggestion. Every UI change is checked at 390px and at 1440px with
  Windows-style 125% scaling (Playwright `deviceScaleFactor: 1.25`), in both
  light and dark (and forced-colors for new controls).
- **One style system, shared.** Colours, fonts, type, space, radii, shadows and every
  `ui-*` component style come from the design system `@vekbui96/design-system`
  (commons theme), pinned to a release tag in `package.json`
  (`github:vekbui96/design-system#vX.Y.Z`). Entry points: `src/styles/design-system.ts`
  (fonts, scale, theme, base) and `src/ui/index.ts` (`components.css`). `src/ui`
  components are thin wrappers that only put the shared classes on the markup.
  Commons defines no tokens or component styles of its own: a new role, variant or
  component is a design-system change (Ve's repo, `D:\projects\design-system`), then
  move the pin. **Innovation loops never edit the design system or move its pin.**
  Apps use semantic roles only (`--bg`, `--surface`, `--text`, `--accent`, ...).
  `src/styles/guard.test.ts` fails on colour literals or functions, font names, weights
  below 400, px above 3px, raw rem spacing, stylesheet `@import`s, and any rule that
  restyles a `ui-*` class beyond its place in the layout (documented exceptions:
  `UI_EXCEPTIONS` there; line exception: a `style-guard-allow` comment with a reason).
  It also checks the pin: a release tag, installed, and the latest tag (warns locally,
  fails in CI). `tokens.test.ts` checks WCAG AA contrast against the pinned theme and
  that the Ops/NFC contracts' "Token roles" cover every role the shared components use.
- Plain, light + dark, phone first. No cards nested inside cards. 44px tap
  targets, visible focus, hover only under `@media (hover: hover)`.

## How to style a new app (5 lines)

1. Wrap nothing: `AppHost` already puts your `App.tsx` in `<AppShell>` (top bar, ~680px column).
2. Build from `@/ui`: `Button`, `Input`, `Select`, `Field`, `ListRow`, `Card`, `Toast`/`useToast`.
3. Extra CSS goes in `src/apps/<id>/<id>.css`, layout only, using `var(--space-*)`, `var(--text-*)` and semantic roles.
4. Numbers get `className="num"` (mono, tabular figures). Optional `tint` in the manifest picks the icon tile colour.
5. `npm run check:app -- <id>` while working, then check 390px and 1440px @1.25, light and dark.

## Commands

- **While working on one app:** `npm run check:app -- <id>`. ESLint + Vitest on
  `src/apps/<id>/` plus any `src/shell`, `src/ui`, `src/registry`, `src/api` or
  `src/styles` files you changed; the registry test and style guard always run.
- **Once before every commit:** `npm run verify` (format check, typecheck, lint,
  all tests). CI runs the full set; it is never scoped.
- `npm run format` after scripted or bulk edits.
- **Never build or deploy from Git Bash**: MSYS rewrites `/commons/`-style paths and
  breaks every asset. Use PowerShell or the workflow.

## Deploy

- **Public:** push to `main` (or `gh workflow run deploy-pages.yml --repo vekbui96/commons`).
  The base path is `VITE_BASE` (`build/target.ts` `resolveBase`; the workflow reads the repo variable
  `COMMONS_BASE`, default `/commons/`). Never hard-code `/commons/` in `src/`: use relative or hash URLs.
- **Private:** `npm run deploy:private` from PowerShell on server-pc, with
  `$env:VITE_PUBLIC_SITE='https://common-v.com/'` set (profile links; clear it after)
  (`scripts/deploy-private.ps1`): builds with `COMMONS_TARGET=private`, checks
  dist, mirrors it into `D:\services\commons-web\` (that folder only). It never
  touches `tailscale serve`; commons-api owns the 8445 handlers (`/` static,
  `/api` -> 127.0.0.1:8790). **Private = tailnet only, never Funnel.** It also
  builds the component library into `dist/components/` (`storybook/CLAUDE.md`;
  `-SkipComponents` keeps the published one).
- **A blank SPA returns 200.** After a deploy, load the page in a browser at phone
  and desktop widths and look at it.
- Every GitHub comment an agent posts as vekbui96 starts with `<!-- claude-agent -->`
  on its own line.

## Innovation loop (`innovation/`)

- After changing any loop elevated file (`innovation\loop.config.json`, `lib.ps1`, `hooks-server.ps1`,
  `elevated-task.ps1`, `deploy-server.ps1`, `rollback-server.ps1`), refresh the admin copy with
  `powershell -NoProfile -ExecutionPolicy Bypass -File innovation\install-task.ps1 -ElevatedOnly` (elevated) and
  then run `& 'C:\Users\Ve Bui\.claude\skills\loop-install\scripts\test-loops.ps1' -Only commons` (source:
  `vekbui96/homelab` `skills\loop-install\scripts\test-loops.ps1`); otherwise the loop's selftest fails with
  `stale=<file>` and server deploys are refused.
