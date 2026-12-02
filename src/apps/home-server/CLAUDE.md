# Server map (home-server)

A static, hand-written map of Ve's home server at `#/apps/home-server`. Internal, public, backend: none. Shown to `tammy` via profiles (not to guests). The live private map is the separate `server-map` app.

- `manifest.ts`: registry entry. `App.tsx`: legend, "On the internet" frame, tunnel link, "Home server" frame with three zone groups, footer.
- `parts.ts`: all the words (zones, parts, notes, connections). `home-server.css`: layout only, tokens only.

Rules:

- **World-readable.** Friendly names only: no host or network names, ports, IPs, paths, service/account names, versions, model names, schedules, data files, other projects not on the map, or which endpoints are public. `parts.test.ts` greps every string and file here; extend `LEAKS`, never loosen it.
- Static on purpose: no API calls, no live status. A zone is line style + word, never colour alone. Keep the footer.

Test: `npm run check:app -- home-server`. By hand: 390px and 1440px at 125% scaling, light and dark.
