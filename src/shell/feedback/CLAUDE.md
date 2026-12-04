# Live feedback (shell feature, private build only)

The "Live feedback" button next to "Private" and its toolbar: notes and screenshots about any page, saved
as a draft batch in the Commons API (`docs/api-contract.md`, `feedback`) and submitted to the Commons loop.

- **Private only.** `main.tsx` imports `./start` behind `COMMONS_TARGET === "private"`; `check-dist` fails the
  public build on `shell/feedback/FeedbackRoot`, `shell/feedback/capture`, "Live feedback" or `modern-screenshot`.
  Shared code (`src/ui/HeaderAction.tsx`, `src/api/client.ts`) never names the feature (a test checks).
- Files: `start.ts` (own React root at the end of body, header action), `store.ts` (on/off), `tools.tsx`
  (the tool list: add a tool there + handle it in `FeedbackRoot.tsx`), `useDraft.ts` (server draft),
  `capture.ts` (modern-screenshot, pinned), `SelectLayer`, `MobileFrame` (same-origin iframe), `ReviewDialog`.
- Items get the placeholder note `NO_NOTE` at capture; the form requires a real note before submit.
- Privacy: the repo is public. Fixture notes are obviously fake; no API paths in comments of shared files.
- Test: `npx vitest run src/shell/feedback build/check-dist.test.ts`; UI with a mocked API at 390/1440.
