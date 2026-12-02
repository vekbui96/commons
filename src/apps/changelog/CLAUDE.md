# Changelog

A dated, hand-curated list of shipped work at `#/apps/changelog`, newest first, with a project filter. Internal, public, backend: none. Given to `recruiter` in the bundled profiles; assignable to any profile.

- `manifest.ts`: registry entry. `App.tsx`: intro, project filter (segmented buttons), count, the list.
- `parts.ts`: every entry (date, project, title, problem, shipped) and `formatDate`. `changelog.css`: layout only, tokens only.

Rules:

- **Built at authoring time from git history; never fetched at runtime.** Public projects only: portfolio, contact API, CardLens, Commons, the loops as a whole. Group trivial commits; plain, specific, no hype.
- **World-readable.** No host names, ports, paths, repo or account names, versions, model names, budget numbers or links. `parts.test.ts` greps every string and file here and checks the order; extend `LEAKS`, never loosen it.

Test: `npm run check:app -- changelog`. By hand: 390px and 1440px at 125% scaling, light and dark.
