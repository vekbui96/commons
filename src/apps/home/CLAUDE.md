# Home

Home controls through Home Assistant (lights, plugs, thermostat, speakers, camera stills, by room) at `#/apps/home`. Internal, **private**, backend: `/api/apps/home/` (contract `docs/api-contract.md`, "home"; plan `D:\projects\plans\2026-12-10-home-controls`).

- `App.tsx`: hub banner, devices by room (`?view=activity` for Recent activity). `Tiles.tsx`: one tile per domain. `Activity.tsx`: `GET /audit`.
- `useHome.ts`: `GET /devices`, then the SSE stream (own reconnect when the browser gives up), optimistic actions with rollback.
- `model.ts`: pure logic (reducer, rooms, wording, steps; tested). `api.ts`: every call via `appApiUrl("home", ...)`. `home.css`: layout only, tokens only.

Rules:

- **Nothing silent:** every typed error is a visible line in the tile or a notice; hub down = banner + stale tiles + controls off.
- Sliders send on release; the set point after 700 ms idle (the API allows 30 actions/min). Camera refresh waits 10 s.
- `fakeHome.ts`: MADE-UP devices only (never real names, rooms or stills); tests and stories. Never in public Commons (check-dist).

Test: `npm run check:app -- home`. By hand: Storybook `Apps/Home`, 390 and 1440 @1.25, light/dark.
