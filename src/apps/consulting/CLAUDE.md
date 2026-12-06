# Consulting

Clients, deal pipeline, next steps, notes, engagements, hours and tracked invoices at `#/apps/consulting`. Internal, **private**, backend: `/api/apps/consulting/` (contract `docs/api-contract.md`, `consulting`; plan `D:\projects\plans\2026-12-05-consulting`).

- `App.tsx`: screens by `?deal=<id>` / `?client=<id>` / `?view=clients`. `Overview` (`SummaryStrip`, `TodayList`, `Pipeline` of `DealCard`s or `ClientList`, `ClientForm`/`DealForm`), `ClientPage` (details, deals, `NotesTimeline`), `DealPage` (stage, `NextStepForm`, `EngagementForm`, `EngagementView` = totals + `TimeEntryForm` + `InvoiceList`, `StageHistory`).
- `types.ts`: wire shapes. `api.ts`: every call via `src/api/client.ts` (`PREFIX` is a literal: check-dist looks for it). `model.ts`: money, hours, dates, wording (tested). `useMoveDeal.tsx`: stage moves; Lost opens `LostReasonDialog` first.
- `consulting.css`: layout only, tokens only. Board from 64rem, stacked list grouped by stage below.

Rules:

- **Client data never in source.** `fakeConsulting.ts` (contract as an in-memory fake, made-up "(sample)" clients) feeds tests, stories (`storyKit.ts`) and the mocked browser check; `import type` only (Node loads it).
- Money is integer cents shown as USD; hours are typed (1.5 or 1:30) and sent as whole minutes. `?date=` (browser's local date) on `/today` and `/summary`.
- The Commons loop never touches this folder (protected in `innovation/loop.config.json`); its Live feedback goes to the agents.

Test: `npm run check:app -- consulting`. By hand: 390 and 1440 @1.25, light/dark, `/api` mocked with `fakeConsulting`.
