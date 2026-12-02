# Resume tailor

Tailors a pasted resume to a pasted job posting at `#/apps/resume-tailor`. Internal, public, backend: none. In no bundled profile; Ve turns it on per profile in the Profiles editor.

- `App.tsx`: the seven steps (inputs left, results right from 64rem; draft full width). `parts.ts`: fixed wording and question templates; `checks.ts` holds its own check messages.
- Pure, tested logic: `dictionary.ts` (skills, tools, certifications + aliases; extend here), `terms.ts` (alias regexes), `extract.ts` (posting), `resume.ts` (sections, entries), `match.ts` (coverage, score), `checks.ts` (format), `draft.ts` (questions, bullets, draft, Markdown), `tailor.ts` (one `TailorResult`, version 1, for a later private step).
- `storage.ts`: only the resume, key `commons.resume-tailor.resume`, every access in try/catch. `resume-tailor.css`: layout only, tokens only.

Rules:

- **Everything stays in the browser.** No fetch, XMLHttpRequest, sendBeacon, WebSocket or API client; `parts.test.ts` fails if any appears. No AI wording in the UI.
- Never add a skill the user didn't confirm (Yes). The score is labelled an estimate. Tests use only the fictional `sample.fixture.ts`; the leak rules in `parts.test.ts` cover every file here.

Test: `npm run check:app -- resume-tailor`. By hand: 390, 768, 1440, 1920px, light and dark.
