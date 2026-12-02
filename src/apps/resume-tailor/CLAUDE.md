# Resume tailor

Tailors a pasted resume to a pasted job posting at `#/apps/resume-tailor`. Internal, public, backend: none. In no bundled profile; Ve turns it on per profile in the Profiles editor.

- `App.tsx`: the seven steps (inputs left, results right from 64rem; draft full width); top 5 gap questions, the rest behind a toggle (answered ones always show). `parts.ts`: fixed wording and question templates; `checks.ts` holds its own check messages.
- Pure, tested logic: `dictionary.ts` (skills, tools, certifications + aliases; extend here), `terms.ts` (alias regexes), `extract.ts` (posting), `resume.ts` (sections, entries), `match.ts` (coverage, score), `checks.ts` (format), `draft.ts` (questions, bullets, draft, Markdown), `tailor.ts` (one `TailorResult`, version 1, for a later private step).
- `storage.ts`: only the resume, key `commons.resume-tailor.resume`, every access in try/catch. `resume-tailor.css`: layout only, tokens only. `sample.ts`: the fictional example behind "Try an example" (also used by tests). Sample mode never saves, so the user's saved resume is untouched; "Clear example" restores it (or empty).

Rules:

- **Everything stays in the browser.** No fetch, XMLHttpRequest, sendBeacon, WebSocket or API client; `parts.test.ts` fails if any appears (top-level files). No AI wording in the public UI.
- **`private-ai/` is private build only**: saved AI rewrite jobs (Tailor + Rewrite with AI, Jobs, Questions, My context) on `/api/apps/resume-tailor/` via `src/api/client.ts`; contract: the resume-tailor section of `docs/api-contract.md`. `App.tsx` imports it only behind `COMMONS_TARGET === "private"`; `check-dist.mjs` keeps it off Pages. Tests mock the API (`mockApi.ts`).
- Never add a skill the user didn't confirm (Yes). The score is labelled an estimate. The sample stays fictional and generic (reserved example contacts); tests use only it. The leak rules in `parts.test.ts` cover every file here.

Test: `npm run check:app -- resume-tailor`. By hand: 390, 768, 1440, 1920px, light and dark.
