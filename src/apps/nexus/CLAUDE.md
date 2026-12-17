# Nexus

The Project Nexus page (ESP32 desk companion: devices and their secrets, character, prefs, notes, tasks, memory, history, logs) at `#/apps/nexus`. Internal, **private**, backend: `/api/apps/nexus/` (contract `docs/api-contract.md`, "nexus", owner routes; plan `D:\projects\plans\2026-12-16-project-nexus`).

- `App.tsx`: health gate (404 = "not deployed", `disabled`/`misconfigured` banners), test-notification button, one view at a time via `?view=` (`ui-tabs`). `Devices.tsx`, `Character.tsx`, `Lists.tsx`: the views. `bits.tsx`: notice, loading/error, badge.
- `model.ts`: pure wording and times (tested). `api.ts`: every call via `appApiUrl("nexus", ...)`. `nexus.css`: layout only, tokens only.

Rules:

- **The device secret is shown once** (POST /devices answer) and never stored or logged by the page; "I've saved it" drops it from state.
- The provisioning line is the shipped firmware command `provision <id> <secret>`, pasted into the device's USB serial console (`provisionCommand`). Change it only if the firmware changes.
- The device never speaks: the character has no voice (the API ignores `voice`).
- Nothing silent: every failed call is a visible line (`errorText`). `fakeNexus.ts`: MADE-UP data only, tests and stories.

Test: `npm run check:app -- nexus`. By hand: Storybook `Apps/Nexus`, 390 and 1440 @1.25, light/dark.
