# Loops & queue

Ve's work view at `#/apps/loops-queue`: each innovation loop now (step tracker), the job queue, recent runs, events. Internal, **private**, backend: `GET /api/apps/loops/view` (the hub's `work-view.json`, schema 1; contract `plans/2026-12-02-server-architecture/work-view-contract.md`).

- `view.ts`: types, `parseView` (strict top level, lenient below), polling/staleness, step labels, queue columns, next up, error sentences. `fixture.ts`: tests only.
- `App.tsx`: header (freshness, budget chip), sections. `Now.tsx`: loop cards + `StepTracker`. `Queue.tsx`: board. `History.tsx`: recent runs table, event feed. `useWorkView.ts`: 15 s polling while busy, 60 s idle, none while hidden.
- `loops-queue.css`: tokens only.

Rules:

- Read only. Never says "started" for shadow-mode jobs; `queue.mode` off/shadow/live drives the board. Links: https only.
- Stale after 6 min while busy, 20 min idle. 503 `*_not_ready` / 404 = missing (quiet message). A failed refresh keeps the last good view.

Test: `npm run check:app -- loops-queue`. By hand: 390 and 1440 @1.25, light/dark, with the fixture mocked in Playwright.
