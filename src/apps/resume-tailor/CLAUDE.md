# Resume tailor

Tailors a pasted resume to a pasted job posting at `#/apps/resume-tailor`. Internal, public, backend: none. In no bundled profile; Ve turns it on per profile in the Profiles editor.

- `App.tsx`: the seven steps (inputs left, results right from 64rem; draft full width); top 5 gap questions, the rest behind a toggle. `parts.ts`: fixed wording (incl. the template help); `checks.ts` holds its own check messages.
- Pure, tested logic: `dictionary.ts`, `terms.ts`, `extract.ts` (posting), `resume.ts` (sections, entries; knows template markdown), `match.ts`, `checks.ts`, `draft.ts` (questions, bullets, plain draft), `tailor.ts` (one `TailorResult`).
- **Template format** (front matter header, `## Section`, `### Company | Title`, `_dates_`, `#### Group`, `- **Label:** a, b`): `model.ts` (the `Resume` model), `template.ts` (parse with warnings, lossless serialize, `BLANK_TEMPLATE`), `fromText.ts` (plain text -> model), `tailorModel.ts` (the draft on the model: bullets under the chosen entry/group, skills into the matching label line).
- **PDF**: `layout.ts` (pure layout engine: wrapping, pagination, keep-with-next, running header, CONTINUED, footer), `pdf.ts` (pdf-lib, standard Helvetica, real text). Only ever `import("./pdf")` lazily, so pdf-lib stays out of the main bundle. `storage.ts`: only the resume, key `commons.resume-tailor.resume`, try/catch. `sample.ts`: the fictional example (plain + `SAMPLE_TEMPLATE`), the only resume tests may use. Sample mode never saves.

- **Everything stays in the browser.** No fetch, XMLHttpRequest, sendBeacon, WebSocket or API client; `parts.test.ts` fails if any appears (top-level files). No AI wording in the public UI. Never commit a real resume, even as a fixture.
- **`private-ai/` is private build only**: saved AI rewrite jobs on `/api/apps/resume-tailor/` via `src/api/client.ts` (contract: `docs/api-contract.md`); `structure.ts` maps model <-> contract sections (structured: entries with `ref` to resume ids, header never a section; plain/old versions matched by text). `api.createJobs` resends in the old 60-line plain shape if an older API refuses (`legacyJob`). `App.tsx` imports it only behind `COMMONS_TARGET === "private"`; `check-dist.mjs` keeps it off Pages. Tests mock the API. `AiPrivacy.tsx` (My context): per-provider private-data switches (`getResumeAiPrivacy`/`setResumeAiPrivacy` in client.ts); unknown = off and disabled; turning one on needs the in-page confirm.
- Never add a skill the user didn't confirm (Yes). The score is labelled an estimate. The leak rules in `parts.test.ts` cover every file here.

Test: `npm run check:app -- resume-tailor`. By hand: 390, 768, 1440, 1920px, light and dark.
