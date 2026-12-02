# Agentic Workflow: How My Agents Ship (agent-loops)

A static, one-page case study of Ve's innovation loops at `#/apps/agent-loops`. Internal, public, backend: none. Given to `recruiter` in the bundled profiles; assignable to any profile.

- `manifest.ts`: registry entry. `App.tsx`: intro, the flow (numbered steps), safety rails, why, three stories, footer.
- `parts.ts`: all the words. `agent-loops.css`: layout only, tokens only.

Rules:

- **World-readable.** No host or network names, ports, IPs, paths, script or repo names, account or service names, versions, model names, budget or usage numbers, links, or other projects on the server. `parts.test.ts` greps every string and file here; extend `LEAKS`, never loosen it.
- First person throughout ("I", "my"), never "Ve", and nothing about plan usage or budgets (tested, manifest included).
- Static on purpose: no API calls, no fetching. Facts come from the loops' own rules and issue history; re-check them before changing wording. Keep the footer.

Test: `npm run check:app -- agent-loops`. By hand: 390px and 1440px at 125% scaling, light and dark.
