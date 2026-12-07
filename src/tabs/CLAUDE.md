# Homepage tabs

The chips under the homepage top bar. One file per tab: `defs/<id>.ts`, default-exporting `defineTab({...})`.

- `types.ts`: `TabDefinition` = `apps` (lists apps by `filter.appVisibility`) | `link` (`url`: https, `#/...` or same-origin `/path`) | `page` (`app`: an internal app id, rendered in the tab) | `panel` (`load: () => import("...")`: a shell-level view, e.g. the private Profiles editor in `src/profiles/editor/`; the dynamic import keeps it out of the public bundle with the def).
- Private panels today: Ops (`defs/ops.ts`, order 25, `src/shell/ops/`: the ops hub mounted live from `/ops/embed/v1.js`, badge = its "Needs you" count, kept fresh with the tab closed by its `background` poller), Consulting (`defs/consulting.ts`, order 27, `src/shell/consulting/`: the private `<consulting-desk>` from `/consulting/embed/v1.js`, repo `vekbui96/consulting`; `#/tab/consulting/<clientId>`; badge = overdue next steps + gates, also polled in the background), Profiles (order 30) and NFC controls (`defs/nfc.ts`, order 35, `src/shell/nfc/NfcPanel.tsx`: the `<nfc-controls>` editor from `/nfc/embed/v1.js`; the public `#/t/<id>` runner route is in `src/shell/AppRoutes.tsx`, not a tab). Every panel view is wrapped in `src/shell/PanelErrorBoundary.tsx`; chip counts go through `src/shell/tabBadges.ts`.
- A panel may set `subroutes: true` (Ops and Consulting do): `#/tab/<id>/<sub>` (kebab-case, `isTabSub`) passes `sub` and `onSubChange` to the view (`PanelViewProps`); `onSubChange` pushes a history entry, unless it is the current URL. Any other tab redirects a sub-route to `#/tab/<id>`. `subPath`/`acceptsSub` in `registry.ts`. `backTarget` still accepts only `/tab/<id>`.
- A panel may set `fullWidth: true` (Ops does): from 48rem the tab content and footer use `--column-full` (~1440px, which the header uses on every tab) instead of the ~680px column (`data-width="full"` on `.home`, `src/shell/home.css`). The view must be fluid.
- A panel may have `background: () => import("...")` (default export starts work at page load, returns a stop fn; `src/shell/tabBackgrounds.ts`). Private tabs only (`validate.ts`).
- `registry.ts`: glob discovery, `availableTabs`, `defaultTab` (lowest `order` that is not a link), `resolveTab`, `tabPath`.
- `validate.ts`: rules, checked for every def by `registry.test.ts`. `icons.tsx`: the inline SVGs (`icon` names).

Rules:

- `visibility` is a plain literal and the only `visibility:` in the file (the build reads it; that is why the apps filter key is `appVisibility`). Private tabs are cut from the public bundle (`build/target.ts`, `check-dist`).
- No tailnet hosts in a `url`: the source is public. Routes: `#/` default tab, `#/tab/<id>`, `#/tab/<id>/<sub>` (subroutes panels).

Test: `npx vitest run src/tabs src/shell build`.
