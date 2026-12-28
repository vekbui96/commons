# The public homepage

`#/` on the **public** build: one line that says what the place is, and the visitor's apps as cards. A guest
sees about three, so it is made for a small hand (1 to 5; all 8 public apps still fit).

- `GuestHome.tsx`: the page. Every card is one plain link with its name showing; nothing needs a swipe. On a phone the cards lie one over the other with the last one whole; from 48rem they are side by side.
- `parts.ts`: the words and `ORDER` (the last card lies on top). `guestCards.ts`: apps to cards. `guest.css`: layout only.
- `../cards/`: shared with the private homepage: the link, art and short words of the **public** apps, the table, the design system's card styles.
- Old tab links (`#/tab/...`) open this page (`../AppRoutes.tsx`).

Rules:

- World-readable: first person, plain, nothing private. `BYLINE` says who "I" is; that exact line is the only place on the site with the name. `parts.test.ts` scans the words, every public app's name and description, and the files here, in `../cards/` and in `../frame/` (the frame of the app pages).
- A new public app needs no entry: it shows its manifest's name and description with the default art. Give it a short name and line in `../cards/words.ts` and a place in `ORDER` (a test asks for both).
- No imports from `../hand/` or any private folder.

Test: `npx vitest run src/shell build`, then the built page at 320, 390, 1024 and 1440, light, dark and forced colours.
