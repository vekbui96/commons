# Custom domain + Cloudflare for the public Commons (runbook)

Status: **done (2026-12-12).** The public site is **https://common-v.com/**. Ve chose the **apex**
(`common-v.com`), not the `commons.<domain>` subdomain this runbook was written for: read
`commons.<domain>` below as `common-v.com`. Live state: Pages custom domain `common-v.com` (cert
issued, Enforce HTTPS on); Cloudflare proxied, the four GitHub Pages A records on the apex (step 3's
apex variant), `www` CNAME redirecting to the apex, SSL Full (strict), Rocket Loader and Email
Obfuscation off; https://vekbui96.github.io/commons/ 301s to the domain and keeps the `#/...` hash;
the gateway allows the origin `https://common-v.com` (github.io stays allowed). Repo variables:
`COMMONS_BASE=./` (`/` later, optional), `NFC_LOADER` = the github.io loader, `NFC_GATEWAY` below.
The private build was redeployed with `VITE_PUBLIC_SITE=https://common-v.com/` (profile links).
Step 8 check, 2026-12-12: everything passed at 390px and 1440px (home, `#/apps/<id>`, github.io
redirect keeping the hash, a github.io tag link opening the runner on the domain with the loader
from github.io and the gateway answering, `?profile=`, every asset 200, `cf-cache-status: HIT` on
`/assets/*`, www and http to `https://common-v.com/`). One open item: Cloudflare **Web Analytics
automatic setup is on** (it injects `static.cloudflareinsights.com/beacon.min.js` and posts to
`/cdn-cgi/rum`), against step 6 "no automatic analytics injection"; turning it off is Ve's
(Cloudflare dashboard). Tag links in the contract and `DEFAULT_PUBLIC_SITE` stay on github.io on
purpose (a written tag must outlive the domain).
**Gateway edge done (2026-12-12):** the domain is `common-v.com`; the edge cutover printed `EDGE PASS`
and the repo variable `NFC_GATEWAY` is `https://tags.common-v.com/public/v1` (step 7's first bullet).
The Funnel base `https://server-pc.tail0e4194.ts.net:10000/public/v1` stays up in parallel until
2026-12-26 as the rollback: `gh variable set NFC_GATEWAY --body https://server-pc.tail0e4194.ts.net:10000/public/v1 --repo vekbui96/commons`
then `gh workflow run deploy-pages.yml --repo vekbui96/commons`.
This is the cutover for serving it as `https://commons.<domain>/` with Cloudflare in front, and
the way back. Plan: `plans\2026-12-02-server-architecture\README.md` Phase 2 (decision D2 picks
the domain). The public API gateway's move to its own Cloudflare hostname
(`https://tags.<domain>/public/v1`) is the backend half: contract `docs/nfc-controls-contract.md`
("Public edge (Cloudflare)"), runbook `homelab/stacks/edge/README.md` (vekbui96/homelab PR #11).
This file only uses its result. The two are independent: either can go first.

Cloudflare cannot proxy `*.github.io`. It sits in front of a domain Ve owns, whose DNS is on
Cloudflare, and that domain points at GitHub Pages.

## What the repo already supports (no code change at cutover)

Every switch is a **repo variable** read by `.github/workflows/deploy-pages.yml`. Unset, each one
keeps today's behaviour.

| Variable       | Today (unset)                                | After the cutover                                     |
| -------------- | -------------------------------------------- | ----------------------------------------------------- |
| `COMMONS_BASE` | `/commons/`                                  | `./` during the move, then `/` (optional)             |
| `NFC_LOADER`   | same origin `/nfc-controls/embed/v1.js`      | `https://vekbui96.github.io/nfc-controls/embed/v1.js` |
| `NFC_GATEWAY`  | the current gateway URL (already a variable) | `https://tags.<domain>/public/v1`, after `EDGE PASS`  |
| `COMMONS_API`  | unset (no backend in the public build)       | unchanged                                             |

- `COMMONS_BASE=./` makes asset URLs relative to `index.html`. Routing is by hash, so the page is
  always that one `index.html`, and the same build works at `/commons/` on github.io **and** at a
  domain root. That is what makes the move free of downtime.
- `NFC_LOADER`: on github.io the `<nfc-controls>` loader is a sibling project site on the same
  origin. On a custom domain it is not, so the runner loads it from its full github.io URL (Pages
  sends `Access-Control-Allow-Origin: *`; checked: the module and its bundle load cross-origin).
- `check-dist` refuses a loader that is not an https `.../nfc-controls/embed/v1.js` URL and an
  `index.html` whose assets don't come from the base.
- Private build: profile links the Profiles editor hands out come from `VITE_PUBLIC_SITE`
  (default the github.io address). Set it when running `npm run deploy:private`.

## Who does what

- **Ve only** (accounts, DNS, repo settings): steps 1-3, 5, 6.
- **Backend agent** (commons-backend): step 4.
- **Front-end agent** (commons-frontend): steps 0, 7, 8 (variables, the deploy, checks).
- **The single deploy step** is step 0's `gh workflow run deploy-pages.yml` (or a push to `main`).
  Step 7 re-runs it only if `COMMONS_BASE` moves from `./` to `/`.

## Cutover

0. **Make the live build domain-agnostic (front end, no visible change).**
   `gh variable set COMMONS_BASE --body ./ --repo vekbui96/commons` and
   `gh variable set NFC_LOADER --body https://vekbui96.github.io/nfc-controls/embed/v1.js --repo vekbui96/commons`,
   then `gh workflow run deploy-pages.yml --repo vekbui96/commons`. Check github.io/commons/ as
   usual (390px and 1440px, a `#/apps/<id>` route, an NFC tag link, no console errors). It looks
   exactly as before.
1. **Pick the domain (D2).** Suggested: `commons.<domain>`. The name must be under 64 characters.
2. **Cloudflare + verify the domain (Ve).**
   - Add `<domain>` to Cloudflare and point the registrar's nameservers at it.
   - GitHub **account** Settings > Pages > Add a domain: add the TXT record it shows
     (name `_github-pages-challenge-vekbui96.<domain>`) in Cloudflare, then Verify. Keep that TXT
     record forever; it stops anyone else claiming the domain on Pages.
3. **DNS record (Ve).** In Cloudflare: `CNAME commons -> vekbui96.github.io` (no repo name in the
   target), **Proxy status: DNS only (grey cloud)** for now, so GitHub can issue its certificate.
   Add no other A/AAAA/CNAME records for `commons`: extra records can block the certificate.
   (Apex instead of a subdomain: A `185.199.108.153`, `185.199.109.153`, `185.199.110.153`,
   `185.199.111.153`; AAAA `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`,
   `2606:50c0:8003::153`. Values from GitHub's docs on 2026-12-12; recheck before use.)
4. **Gateway CORS (backend).** Add `https://commons.<domain>` to the gateway's allowed origins
   (`GATEWAY_ALLOWED_ORIGINS`, contract "CORS"). `https://vekbui96.github.io` stays allowed
   forever: written tags point there. Without this the runner on the domain gets `403
origin_not_allowed` and shows the backup copy. The gateway's own edge cutover
   (`homelab/stacks/edge/README.md`) is separate and may come before or after.
5. **Repo custom domain (Ve).** vekbui96/commons Settings > Pages > Custom domain:
   `commons.<domain>`, Save. The site uses a workflow, so no `CNAME` file is needed or read; the
   setting is the only switch. Wait for the DNS check and the certificate (minutes, up to 24 hours
   for "Enforce HTTPS" to become available), then tick **Enforce HTTPS**. If the domain answers
   404, re-run `deploy-pages.yml` once.
6. **Cloudflare settings (Ve).**
   - SSL/TLS mode **Full (strict)** (GitHub now has a valid certificate for the name).
   - Switch the `commons` record to **Proxied (orange cloud)**.
   - Edge certificates: Always Use HTTPS on. HSTS: leave off until the site has run a few weeks
     on the domain; then a short max-age first, no `preload`, no `includeSubDomains` unless every
     subdomain is HTTPS.
   - Speed/Scrape Shield: **Rocket Loader off** (it rewrites `<script type="module">` and breaks
     the app), Email Obfuscation off, no automatic analytics injection (it adds a third-party
     script).
   - **Cache rule** "commons assets": hostname `commons.<domain>` and path starts with `/assets/`
     -> Eligible for cache, Edge TTL 1 year, Browser TTL respect origin. Those names are content
     hashed, so they never go stale. Everything else (`index.html`, `favicon.svg`): default
     (Cloudflare does not cache HTML), so each deploy shows up at once. No purge needed on deploy.
7. **Point the remaining settings at the domain (front end).**
   - `NFC_GATEWAY` to `https://tags.<domain>/public/v1` **only after the backend's edge cutover
     script reports `EDGE PASS`** (`homelab/stacks/edge/README.md`). Until then it stays the
     Funnel base; both run in parallel for two weeks after the cutover. Redeploy. The runner
     (nfc-controls PR #1) treats Cloudflare's own non-JSON answers (502/503/530 HTML, a 429
     without CORS) like a network error and falls back to the backup copy.
   - Optionally `COMMONS_BASE=/` (redeploy). `./` works fine on the domain; `/` only tidies URLs.
   - Profile links: run `npm run deploy:private` with `$env:VITE_PUBLIC_SITE="https://commons.<domain>/"`.
   - Update `CLAUDE.md`, `README.md` and the user skill `public-commons-page` with the new
     address. The tag link in the contract **stays** on github.io (a written tag must keep
     working if the domain lapses).
8. **Check (front end).** In Playwright at 390px and 1440px:
   - `https://commons.<domain>/` renders, tiles show, a `#/apps/<id>` route works, no console
     errors, every asset 200 (`cf-cache-status: HIT` on a second load of `/assets/*`).
   - `https://vekbui96.github.io/commons/` and `.../commons/#/apps/<id>` redirect to the domain
     and keep the hash. **Unverified:** GitHub's docs don't spell out this redirect for project
     sites. It is the observed behaviour; check it here. If it doesn't happen, old links keep
     working only while a copy is served at github.io, so roll back (below) and rethink.
   - An NFC tag link (written as `https://vekbui96.github.io/commons/#/t/<id>?k=...`) still
     opens the runner on the domain and runs: the redirect keeps the hash, the loader loads from
     github.io, the gateway accepts the new origin.
   - `?profile=<id>` links still pick the profile.

## Headers and CSP

GitHub Pages can't set response headers; Cloudflare (Rules > Transform Rules > Response headers)
can. Worth adding: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy` with what the site doesn't use. A CSP must allow, at minimum:

- `script-src 'self' https://vekbui96.github.io` plus a hash for the inline theme script in
  `index.html` (or `'unsafe-inline'`); the NFC loader and its bundle come from github.io.
- `connect-src 'self'` + the NFC gateway origin + `https://vekbui96.github.io` (NFC backup copy,
  visitor profiles file) + the `COMMONS_API` origin if one is ever set.
- `style-src 'self' 'unsafe-inline'` (React style attributes), `img-src 'self' data:`,
  `font-src 'self'`, `frame-ancestors 'none'`.

Ship it as `Content-Security-Policy-Report-Only` first and watch the console for a week. Every new
origin (an app's embed, a new API) means a CSP edit in Cloudflare.

## Rollback

Fast, in this order; each step stands alone.

1. **Ve:** Settings > Pages > remove the custom domain. github.io/commons/ serves again at once.
   With `COMMONS_BASE` at `./` (or unset) it works as is. If it was moved to `/`, unset it and run
   `gh workflow run deploy-pages.yml --repo vekbui96/commons` (about 2 minutes of broken assets).
2. **Ve:** Cloudflare: set the `commons` record to DNS only, or delete it.
3. **Front end:** put `NFC_GATEWAY` back to the Funnel base if it changed (also the gateway
   edge's own rollback), and unset `NFC_LOADER` (optional: the absolute loader also works on
   github.io), then redeploy.
4. **Backend:** keep `https://vekbui96.github.io` in the gateway's allowed origins (it never left).

Old NFC tags and shared links point at github.io, so they keep working through a rollback.
