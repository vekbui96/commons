# Loops & queue

Ve's work view at `#/apps/loops-queue`: "Waiting on you" inbox, each innovation loop now (step tracker), the job queue, recent runs, events. Internal, **private**, backend: `GET /api/apps/loops/view` (the hub's `work-view.json`, schema 1) and `POST /api/apps/loops/actions` + `GET .../actions/<id>`; contract `plans/2026-12-02-server-architecture/work-view-contract.md` ("Inbox").

- `view.ts`: types, `parseView` (strict top level, lenient below), polling/staleness, step labels, queue columns (parked jobs: no column, never next up), inbox labels and action errors, approval tags (`auto` is the hub's, never shown as Ve's), `killed at step X` outcomes, the auto-approve countdown. Options render in the hub's order with its labels (Hold first on a countdown item, and primary). `fixture.ts`: tests only.
- `App.tsx`: header, sections. `Inbox.tsx`: inbox cards (phases idle/write/confirm/sending/pending/applied/rejected/timeout/error; polls 2 s up to 60 s). `Now.tsx`: loop cards. `Queue.tsx`: board + Parked fold. `History.tsx`: runs, events. `useWorkView.ts`: 15 s / 60 s polling.
- `loops-queue.css`: tokens only.

Rules:

- Read only except inbox options. Close and Roll back confirm inline first; text options cap at 2000. Never says "started" for shadow-mode jobs. Links: https only.
- Stale after 6 min while busy, 10 idle. 503 `*_not_ready` / 404 = missing (quiet message). Inbox strings stay in this folder (public check-dist looks for them).

Test: `npm run check:app -- loops-queue`. By hand: 390 and 1440 @1.25, light/dark, with the fixture mocked in Playwright.
