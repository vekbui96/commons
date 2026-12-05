# Component library (private Storybook)

"Components": every reusable component across Ve's sites, one Storybook per app, composed into one host
served by the private Commons at `/components/` (tailnet only). Plan: `D:\projects\plans\2026-12-05-component-library`.

- `../.storybook/`: the Commons Storybook (React, Storybook 10, pinned). Stories sit next to their component
  (`src/ui/<Name>.stories.tsx`, shell parts in `src/shell/**`). `src/storybook/coverage.test.ts` fails when a
  `src/ui` component (or a listed shell part) has no story. Sample data only (`src/storybook/fixtures.ts`,
  `mockFetch.ts`): the repo is public.
- `host/`: the composition host. One local page (About); refs come from `refs.ts` (id = folder under
  `/components/`, `app` = feedback area app id, kebab-case as commons-api's APP_ID). Toolbar: Theme + 390/1440.
- `feedback/`: the "Give feedback" addon (toolbar button + panel) on every story, refs included. It posts a normal
  batch to `/api/apps/feedback/` (same origin, CSRF like `src/api/client.ts`): area `{app, part: "component:
<Name> (<story id>)"}`, route = the story URL, viewport from the canvas width, optional PNG of the canvas.
- Build: `npm run build:components` (PowerShell) = `scripts/build-components.mjs`. Other repos are built
  read-only with their `npm run build-storybook`; the Ops dashboard from a temp copy of D:\hub's HEAD (never in
  place). A ref that fails is skipped and its host entry disabled. `npm run deploy:private` runs it and ships
  `dist/components/`; `-SkipComponents` keeps the published one.
- Never in Pages: `check-dist public` fails on any library file or the addon's names.
- Test: `npx vitest run storybook src/storybook`, then the built library at 390/1440 with a mocked `/api`.
