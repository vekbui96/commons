# 3D studio

Description and/or sketch photo → spec checklist → AI-written OpenSCAD model with sliders, at `#/apps/3d-studio`. Internal, **private**, backend: `/api/apps/3d-studio/` (contract `docs/api-contract.md`, `3d-studio`; plan `D:\projects\plans\2026-12-05-3d-studio`).

- `App.tsx`: screens by `?project=<id>` / `?new=1`, setup note from `GET /status`. `ProjectList`, `NewProject` (+ `PictureInput`: drop, paste, files, camera), `ProjectView` (by state), `SpecChecklist`, `ModelView` (viewer, previews, `ParamSliders`, `ReviewTimeline`, change box = refine, `VersionHistory`, `Presets`, STL/3MF links), `JobStatus` (waiting/running/failed + Retry/Stop).
- `types.ts`: the wire shapes. `api.ts`: every call, via `src/api/client.ts`. `model.ts`: pure logic and wording (tested). `useProject.ts`: polls every 2 s while busy; full versions per summary change.
- **three.js only in `viewer3d.ts`**, loaded with `import("./viewer3d")` by `StlViewer` (own chunk). `RENDERER_OPTIONS.preserveDrawingBuffer` stays `true`: Live feedback's screenshot copies the canvas (tests check both).

Rules:

- three.js colours come from tokens at runtime (`colors.ts`), never literals. Sliders re-render after 700 ms rest, one request at a time (latest wins); Continue is refused while a measurement is missing (the API needs them all).
- `fakeStudio.ts`: the contract as an in-memory fake with a synthetic phone stand (STL + SVG previews from its settings); tests, stories and the mocked browser check only. `import type` only (Node loads it). Real pictures never go in the repo. The picture hint is Ve's wording.
- Stories for each reusable part (`storyKit.ts`); `src/storybook/coverage.test.ts` lists them.

Test: `npm run check:app -- 3d-studio`. By hand: 390 and 1440 @1.25, light/dark, `/api` mocked with `fakeStudio` (WebGL needs a real browser).
