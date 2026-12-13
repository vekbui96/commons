# Riftbound Matchup Companion

Shen matchup prep (summary, threats, sideboard planner, quick reference) at `#/apps/riftbound`. Internal, public, backend: none.

- `data/cards.json`: official card snapshot; `data/cards.lite.json`: the ~300 cards loaded up front (legends, kits, content). Refresh both: `node scripts/riftbound-cards.mjs` (`--check` first); after a content change `node scripts/riftbound-lite.mjs`. Never hand-edit.
- `content/*.ts`: sources, format and ban list, Greg's deck versions, matchups, tournament results. `model.ts`: the types.
- `cards.ts` (text, glossary, categories, answers), `deck.ts` (swaps, checks, export), `view.ts` (what a matchup shows).
- `App.tsx`, `Bar.tsx` (sticky matchup bar), `Picker.tsx`, `Threats.tsx`, `Sideboard.tsx` (swaps first, editor behind "Edit swaps"), `bits.tsx`; wording in `parts.ts`; `riftbound.css` layout only.

Rules:

- Never invent card text, lists, rates or advice. Every note, plan and threat rating carries a `Provenance`; AI analysis says so.
- Card names in content must match the snapshot exactly (`content.test.ts`). Images hotlink Riot's CDN; never copy them or guide text into the repo.

Test: `npm run check:app -- riftbound`. Check 390px and 1440px, light and dark.
