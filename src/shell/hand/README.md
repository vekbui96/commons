# The Hand (private homepage)

`#/` and `#/all` on the **private** build only: a hand of cards, what's waiting on you, Find and every app by
purpose. The public site keeps `src/shell/Home.tsx` at `/`; here the tabs live at `#/tab/<id>` (`Home ownRoot`).

- `catalog.ts`: builds the cards from the app and tab registries. `ENTRIES` holds short names, one-liners and groups; `DEFAULT_HAND` the first hand. A new app needs no entry (it shows under "More" with the default art). "Set aside" = off the homepage, still in All and Find.
- `today.ts` (pure) + `useToday.ts`: Ops' count (from `../ops/background.ts`), the loops view and the plans list. **It may say "Nothing is waiting on you" only when Ops and Loops both answered, fresh.** Never read a missing or odd answer as empty: throw. The hub's `suggestions` (already in its `needsYou`) leave the headline and get one quiet row; when the field is missing they stay in the count, never read as 0.
- `pins.ts`: which cards are in the hand, on this device (localStorage `commons-hand`, at most 9).
- `Hand.tsx` (swipe, tap, keyboard; every card is a real link), `TodayPanel.tsx`, `FindDialog.tsx` + `useFind.tsx` (`/`), `HandHome.tsx`, `AllPage.tsx`, `art.tsx` (own art per card, else the default).
- `designSystem.ts`: the design system's opt-in card styles, the `table` and `playing-card` scoped themes and Grenze. `hand.css` is layout only.

Rules:

- Loaded only through the build-time private literal in `AppRoutes.tsx`; `check-dist public` fails on its code, words, storage key, styles or font. Don't import from here in shared code.
- Short names and lines live here, never in a manifest, so the public site keeps its own words.
- No controls that do nothing: a feature without its API stays out.

Test: `npx vitest run src/shell build`, then the built page at 320, 390 and 1440 @1.25, light, dark and forced colours.
