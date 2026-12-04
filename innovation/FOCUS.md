# Focus

<!--
Ve's steering for the loop's proposals (LOOP.md section 5, step 0). Edit freely; keep it short.
The loop reads this file at the start of each run and never writes it (the guard blocks writes here).
Empty (only headings and comments) or missing = no steering: the loop proposes from its own judgment.
It weights what the loop PROPOSES; it never changes what the loop may build (LOOP.md rules 7 and 8 win).
Edit it in D:\projects\commons\innovation, commit and push so the laptop copy agrees.
-->

## Priorities (in order)

<!-- KIT: starter list written from the recon report's "Where the value is" section. One line each,
concrete enough to judge a proposal against. -->
1. Ve's Live feedback is the only source of work: plan exactly what a batch's items ask for, grouped per target app, nothing extra.
2. Mobile first and Windows-good: every visible change is checked at 390px and at 1440px @1.25, light and dark.
3. Small, reversible changes inside one app's folder (the wall between apps holds).
4. A test that fails before the change for every bug item.

## Avoid

<!-- KIT: things the owner does not want PROPOSED at all (not even as Manual / needs the owner), from recon
"Out of scope" and anything the owner said. -->
- Ideas that no feedback item asked for (this loop has no free brainstorming).
- Schema migrations, auth/CSRF/origin handling, secrets, deploy scripts, the feedback inbox itself, the Loops app, Ops, NFC controls: Manual / needs Ve.
- Making a private app public, or putting private page content, notes or screenshots into a public repo.
- Large redesigns, new dependencies, new apps (a new app is a plan item marked Manual / needs Ve).
