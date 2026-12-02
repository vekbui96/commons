# Live server map

A live map of server-pc at `#/apps/server-map`, laid out like the public `home-server` map (design only, no imports). Internal, **private**, backend: `GET /api/apps/server-map/architecture` (schema v1, the hub's architecture.json, every 15 min; see docs/api-contract.md).

- `map.ts`: schema types, `parseMap`, staleness, drift count, connections, https-only links, error sentences. `zones.ts`: zone text, `classify` (funnel = Public, serve = My devices only, loopback / data / no route = The server itself, else "Couldn't place" with the reason), sections, state pill, port + bind, routes, checks, "talks to".
- `sections.ts`: Repos (role, sync with main, live head vs source, deploys to, run by) and Tasks (groups, last result, schedule, acts on), plus "Deployed from" / "Touched by" for host cards.
- `App.tsx`: freshness + refresh, filter, drift, legend, "On the internet", tunnel, "Home server" (only what runs/listens/is kept; no repos, no tasks except listeners). `ListSections.tsx`: Repos and Tasks below it. `Item.tsx`: one card (pill, port, → talks to; details on tap). `useArchitecture.ts`: 60 s refresh + on focus.
- `fixture.ts`: sanitized, real-shaped map for tests only (fake tailnet name). `server-map.css`: tokens only.

Rules:

- State is symbol + word (`PILL_META`): ok / warn / down / disabled (on purpose) / unknown. A zone is line style + word. Links: https only.
- Over 30 min old shows the stale banner. A failed refresh keeps the last good map. Zones come from the data, never from names. No real hostnames or data in source.

Test: `npm run check:app -- server-map`. By hand: 390, 1440 @1.25 and 1920, light/dark, against a mocked endpoint in Playwright.
