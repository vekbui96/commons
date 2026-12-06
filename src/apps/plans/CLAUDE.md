# Plans

Every plan in `vekbui96/plans` as a board, each plan rendered, and the "How it works" system map, at `#/apps/plans`. Internal, **private**, read-only, backend: `/api/apps/plans/` (contract `docs/api-contract.md`, `plans`; plan `D:\projects\plans\2026-12-05-plans-viewer`).

- `App.tsx`: screens by `?plan=<slug>` / `?doc=<path>` / `?view=map` (`?status=` filters the board); every error is a notice with Try again, never blank. `PlansBoard` (cards + status chips), `PlanPage` (`PlanView`, `OpenQuestions`, `DocView`), `HowItWorks` (groups of node buttons, SVG lines from 48rem, details panel, flow steps).
- `Markdown.tsx`: marked tokens -> React elements. **Never set HTML from a plan**: raw HTML shows as text (only `<br>` honoured). Links via `model.ts` `resolveLink` (plan / doc / external / anchor / text).
- `Mermaid.tsx` + `renderMermaid.ts`: `import("mermaid")` only there (own chunk), securityLevel strict, colours from tokens at runtime.
- `model.ts`: pure logic (tested). `plans.css`: layout only, tokens only.

Rules:

- `fakePlans.ts`: the contract as a fake with MADE-UP plans and a generic map (the real ones are private); tests, stories (`storyKit.ts`), mocked browser check. `import type` only.
- Read-only: no writes, ever.

Test: `npm run check:app -- plans`. By hand: 390 and 1440 @1.25, light/dark, `/api` mocked with `fakePlans`.
