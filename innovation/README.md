# Commons innovation loop

An unattended job on server-pc that turns your **Live feedback** batches into plans and, once you approve a
plan, builds, tests, merges, deploys and verifies it on its own. Same design as the other loops on this box
(see `D:\projects\CLAUDE.md`, "Innovation loops"); set up and operated with the `innovation-loop` agent.

## This loop runs only on your Live feedback

The Commons loop has no ideas of its own. Its only input is a batch you submit with the **Live feedback** tool
in the private Commons (button next to "Private": Mouse, Screenshot, Mobile; then one card per item with a
note and an area). Your direct chat requests do not go through it: ask as usual and the Commons agents handle
them end to end. The loop touches only issues labelled both `loop:proposal` and `loop:commons` in
`vekbui96/ops-hub`.

**Ops too (2026-12-04).** Feedback about the Ops tab is planned and built here as well, for the ops hub
dashboard UI only (`vekbui96/ops-hub` `dashboard/src` + `dashboard/test`, area `hub-ui`, label `area:hub-ui`).
The hub's oversight machinery (scripts, action server, registry, state, queue, auto-approve, AUTONOMY.json,
health / budget) and any control that can POST stay Manual / needs Ve; a new read-only data field the dashboard
needs is planned as Manual. The guard confines the ops-hub clone to `dashboard/src`, `dashboard/test` and
`dashboard/dist` (`repos[].allowPaths` / `writePaths`), and `merge-pr.ps1` refuses anything else.

**Privacy.** `vekbui96/commons` and `vekbui96/commons-api` are public. Your notes and screenshots never leave
server-pc: commons-api keeps them, writes the batch to the spool `D:\services\commons-feedback\outbox\`, and
the loop reads a validated copy. Plan issues (in the private ops-hub) carry a neutral summary, the parts and
the batch/item ids only; the runner (not Claude) renders and publishes them after a check that refuses any
plan quoting 6+ consecutive words of a note, or carrying a link, a path or an image. Merges into the public
repos are refused when an added line quotes a note or names a feedback id. PRs carry no screenshots.

**App proposals (2026-12-04).** A batch with `batchKind: "app-proposal"` ("Propose an app" in private Commons:
name, summary, audience, must-haves, private or public, optional sketches) becomes ONE plan issue in ops-hub,
labelled `loop:proposal`, `loop:spec`, `loop:commons`, `kind:new-app`, `app:<new id>`, `area:*`. It quotes
your idea (ops-hub is private), lists ordered parts under `## Slices` (app shell and registry entry first,
then a commons-api router only if the app stores data, then features; each Size S or M, at most 6), what is
not planned, and a budget note (how many small and full build sessions, their caps, the plan-budget verdict).
Nothing is built until you approve the plan; then the runner opens one issue per part, chained with
`loop-deps`, and builds them in order through the plan's approval. Every part builds a **private** app. For a
public proposal the last part, **Make public** (`kind:make-public`), applies the public-commons-page rules
(leak-guard `parts.test.ts`, `check-dist public`) and flips the manifest to public: it needs its **own**
`approved`, and nothing reaches Pages before it merges. The guard and `merge-pr.ps1` allow a new app's folder
`src/apps/<id>/` in both repos and, for `kind:new-app` steps only, `CREATE TABLE`/`CREATE INDEX` of the app's own
`<id_>` tables in commons-api `src/apps/<id>/` (never ALTER/DROP, never `src/core/`); the Make public step may
change only the app's folder and must ship `parts.test.ts`. Code, PR text and commits are refused if they
repeat 6+ words of your summary or must-haves. Not automated: the contract doc section for a new API
(`docs/*contract*.md` stays protected), profiles, anything Ops / hub / NFC / auth. Code: `feedback.ps1`
("App proposals"), tests `test-app-proposals.ps1`.

## How it works

Design and decisions: `D:\projects\plans\2026-12-04-live-feedback\loop-design.md`. There is **no daily
trigger**. The task `innovation-loop-commons` is started by the shared starter: today the approval watcher
(`innovation-loop-watch`), which starts it when a submitted batch has no plan yet or when you approve a plan;
once the work queue is live (`hub-queue`), the queue's `loop-feedback` and `loop-build` jobs do the same, and
the watcher entry retires with the flip. The shared setup (lock, preflight, the elevated selftest, the queue
precheck, the clones) runs once in PowerShell; then it starts **one headless `claude -p` session per job**
(`--permission-mode dontAsk`, explicit allowlist, `guard.mjs` PreToolUse hook told the session kind) under a
reduced token, each with a prompt naming its one job and only the [`LOOP.md`](LOOP.md) sections it needs, and
its own model, turn cap and time limit from [`sessions.json`](sessions.json). Each run:

1. **Phase A (build), up to `-MaxBuilds` (default 3) plans, one session each, strictly one after another.**
   Takes the oldest open `loop:proposal` + `loop:commons` + `approved` issue whose approval really came from
   you (`check-approval.ps1`, against the issue's event history) and is not held (`/hold` or `loop:hold`).
   Builds the ticked parts on `loop/<issue>-<slug>` (one PR per repo, commons-api first), runs
   `test-gate.ps1`, waits for CI with ONE `wait-ci.ps1` call, merges with `merge-pr.ps1` only when CI is green
   on the PR's exact head commit, then `deploy.ps1` deploys and verifies, rolling everything back on failure.
   Success: `loop:deployed`, closed. Failure: `loop:failed`, comment, left open, and Phase A stops. **If a
   build session merged something whose deploy was neither verified nor rolled back and verified, the runner
   stops the whole run** (LOOP-RESULT FAILED).
2. **Phase B (plan), a separate session, only when a batch waits and there are enough free slots.** The
   runner validates the oldest batch (ids, sizes, PNG signatures, sha256), copies it to
   `~\.innovation-loop-commons\feedback\<batchId>\`, writes `status\<batchId>.json` = `picked-up`, and starts a
   Sonnet session that writes one plan file per target app. The runner checks every plan (privacy, every
   item in a part or under "Not planned", one plan per app), opens one ops-hub issue per app, writes status
   `planned` with the issue refs (your Live feedback inbox shows them) and moves the batch to `processed\`. If
   the checks refuse the plans, the runner starts ONE repair session in the same run with the exact problems
   (e.g. a part over 1200 characters, an item in no part, an app with no plan). Still refused, or publishing
   fails: status `failed` + `reason: "needs-ve"` + a short note (Ops shows it as Needs you), the batch stays in
   `outbox\`, and the run is LOOP-RESULT FAILED. A batch a run left `picked-up` (the run died mid-planning) is
   retried by the next run, and marked `failed` once it has had 2 tries; nothing stays "Being planned" silently.
   Retry a failed batch: `powershell -ExecutionPolicy Bypass -File innovation\retry-feedback.ps1 -BatchId <id> -Start`
   (not elevated; clears its status and try counter and starts the task). A batch whose items
   are all outside the Commons loop (e.g. app `ops`, the ops hub's own repo) or manual opens no issue: its
   status becomes `rejected` with `reason: "needs-ve"`, the run stays OK, and the summary and run data
   (`needsVe`) say "needs Ve: N item(s) outside the Commons loop"; Ops shows it as Needs you.

**Plans and slots.** One issue per target app per batch, labelled `loop:proposal`, `loop:commons`,
`app:<id>`, `area:front` / `area:api` (and `size:small`). A plan holds one of the 6 slots while it awaits your
review; a batch is planned only when it has a free slot for each of its target apps, otherwise it waits.

**Models and caps** ([`sessions.json`](sessions.json), yours). Build sessions run on `claude-opus-5-5`, or
`claude-sonnet-5-5` when the plan carries `size:small`; plan sessions run on `claude-sonnet-5-5`.
`-Model` / `-MaxTurns` on run-loop.ps1 override every session for one run.

**Plan budget** (ops consolidation decision 8). Before every session the runner reads
`D:\hub\state\plan-budget.json`: `normal` = as always; `no-opus` = no Opus session (an Opus build is deferred,
still approved); `hold` = no session at all. A missing, unreadable, unknown or stale file = `unknown` = no
Opus (logged as a WARN). `run-loop.ps1 -IgnoreBudget` skips it for a supervised run.

**No-op runs cost nothing.** With nothing buildable and no batch waiting, the run ends before any session
with `LOOP-RESULT: NOTHING-TO-DO`.

**Failed builds: one automatic retry, never silent.** As in the other loops (LOOP.md section 3, "Failure
classes"): a failure outside the change is built once more by a later run; a second failure, and every
failure caused by the change, waits for you and is listed as `Failed, waiting on Ve: #n (reason)`.

## Steering: FOCUS.md

[`FOCUS.md`](FOCUS.md) is yours. In this loop it steers how batches are planned (priorities such as mobile
first, and what to leave out), never what is built without your feedback.

## Approving

- Read the proposal. Add **`approved`** to green-light it. Only you can: the loop checks that the last
  `labeled approved` event was by `vekbui96`, and it can never add the label itself.
- To adjust scope, comment (before or after approving). Your comments (not the loop's, which carry a
  hidden `<!-- innovation-loop -->` marker) are adjustments. Comments from anyone else are ignored.
- If you **edit the issue body after approving**, the loop will not build it until you remove and re-add
  `approved`, so what gets built is what you approved.
- A proposal marked **Manual / needs Ve** is never built or deployed by the loop:
  schema changes, auth/CSRF/origins, the public/private build split and deploy scripts, making an app public,
  the feedback inbox, Loops/Ops, NFC controls, shared kits, new dependencies or apps (LOOP.md rule 8).
- **Parts:** untick a part before you add `approved` to leave it out. After approving, `/hold` (or the
  `loop:hold` label) stops the build.
- PRs carry **no screenshots** (public repos, private build): check the change on the private Commons at
  390px and 1440px.
- To reject: close the issue. The loop will not propose it again.

## Labels

| Label              | Meaning                                  |
| ------------------ | ---------------------------------------- |
| `loop:proposal`    | an idea from the loop                    |
| `loop:spec`        | a spec (also a proposal); never built    |
| `size:small`       | small: built with the cheaper model      |
| `test-only`        | tests only: built with the cheaper model |
| `approved`         | you said go (you set this)               |
| `loop:in-progress` | being built right now                    |
| `loop:deployed`    | shipped, verified live, closed           |
| `loop:failed`      | failed or rolled back; read the comments |
| `loop:retried`     | its one automatic retry was used         |
| `area:front` | which repo(s) it touches | the loop, when opening the issue |
| `area:api` | which repo(s) it touches | the loop, when opening the issue |
| `area:hub-ui` | the ops hub dashboard (ops-hub `dashboard/`) | the runner, when publishing a plan |
| `kind:new-app` | a new-app plan and each of its parts | the runner |
| `kind:make-public` | the Make public part: needs your own `approved` | the runner |

## Install, enable, run

```powershell
# once, from an ELEVATED PowerShell (SSH to server-pc is elevated). S4U by default: no password stored.
D:\projects\commons\innovation\install-task.ps1                      # -ExtraArgs '-ProposeOnly' for the supervised start
#   -LogonType Password asks for your password in the console (Read-Host); an empty one is refused

# then from a NORMAL PowerShell: prove the non-elevated loop can start the elevated task (touches nothing)
powershell -ExecutionPolicy Bypass -File D:\projects\commons\innovation\run-loop.ps1 -SelfTest

Enable-ScheduledTask  -TaskName innovation-loop-commons
Disable-ScheduledTask -TaskName innovation-loop-commons
Start-ScheduledTask   -TaskName innovation-loop-commons       # run once now

# by hand, from a NORMAL PowerShell:
powershell -ExecutionPolicy Bypass -File D:\projects\commons\innovation\run-loop.ps1 -ProposeOnly   # supervised run
powershell -ExecutionPolicy Bypass -File D:\projects\commons\innovation\run-loop.ps1 -DryRun        # everything except the claude call
```

| Task                                  | Runs as                          | Trigger                       | Does                                                                |
| ------------------------------------- | -------------------------------- | ----------------------------- | ------------------------------------------------------------------- |
| `innovation-loop-commons`         | SERVER-PC\VeBui, reduced token  | none (started by the watcher / queue) | `run-loop.ps1` from this checkout                        |
| `innovation-loop-commons-deploy`  | SERVER-PC\VeBui, **highest**    | none (started on demand)      | `C:\ProgramData\innovation-loop-commons\bin\elevated-task.ps1`  |
| `innovation-loop-watch` (shared)      | SERVER-PC\VeBui, S4U            | every 5 min                   | starts this loop's task when you approve a plan or a feedback batch waits (no refill) |

The loop task reads the scripts, `LOOP.md` and `FOCUS.md` from **this checkout**: keep it on `main` and
`git pull` to update the loop. The elevated task runs an **admin-only copy** of `lib.ps1`,
`loop.config.json`, `hooks-server.ps1`, `elevated-task.ps1`, `deploy-server.ps1`, `rollback-server.ps1`:
after pulling changes to any of those, re-run `install-task.ps1 -ElevatedOnly` (elevated). Until you do,
`run-loop.ps1` sees the copy differs and builds only changes that need no server deploy.

## Rights

The task's RunLevel does not make the session unprivileged: Windows gives an admin account's
non-interactive logons (scheduled tasks, S4U or Password) a full token whatever the RunLevel says. So
`run-loop.ps1` starts `claude` through `LowRights.cs`: a UAC-filtered copy of its own token
(CreateRestrictedToken LUA_TOKEN: Administrators deny-only, privileges reduced to SeChangeNotify,
TokenElevation=0) at Medium integrity, created suspended and resumed only after its real token passes the
check. The run log line `reduced child pid ... token: elevated=0 ... adminState=deny-only` proves it.
Privileged steps go through the deploy task: `deploy.ps1` / `rollback.ps1` write
`~\.innovation-loop-commons\elevated\request.json` `{ mode, issue, sha, requestedAt, nonce }`, run
`schtasks /run`, and poll `C:\ProgramData\innovation-loop-commons\results\<nonce>.json`. The elevated
wrapper validates the request as untrusted (fixed keys, mode allowlist, sha on a freshly fetched
origin/main, 15-minute age limit, nonce replay log, lock, scrubbed environment).

## What a deploy does

**Front end (commons), two targets.** Merging main starts the Pages workflow (public build); the loop waits
for that sha's run. When the merge changes a front-end file, it then builds the private target from a clean
worktree at the merge sha (`COMMONS_TARGET=private`, `check-dist private`), copies the live
`D:\services\commons-web` to `~\.innovation-loop-commons\state\commons-web-prev`, and mirrors the build in
(the same steps as `npm run deploy:private`; tailscale serve is never touched). Verification: the private
folder's index.html loads the new entry, every asset exists and the change's string is in it; Pages renders
and carries the string only when the change is in the public bundle. Rollback: the private folder is restored
from `commons-web-prev`, the merge is reverted on main, the revert's Pages run is waited for, and both are
checked again.

**Server (commons-api).** A change to `src/` (not tests), `package.json` or the lockfile goes through the
elevated task: `scripts\backup-db.mjs` takes a VACUUM INTO copy of commons.db into
`D:\services\backups\commons-api` (never restored automatically), then the repo's own `scripts\deploy.ps1
-SkipVerify` runs from the admin-only clone `C:\ProgramData\innovation-loop-commons\clones\commons-api` at
the merge sha (build, dist -> dist.prev swap, service settings, health, its own auto-rollback). The kit then
checks `http://127.0.0.1:8790/api/health` 6 more times with a stable node pid. Rollback: `scripts\deploy.ps1
-Rollback` (dist.prev back) and a revert on main. A schema change is never built by the loop.

**Ops dashboard (ops-hub, `hooks-hubui.ps1`).** No CI on ops-hub: `merge-pr.ps1` runs the local gate (dashboard
`npm ci`, `npm run verify` = typecheck + build + vitest incl. the safety rules, the hub suite's dist checks, a
headless load of the built `<ops-hub>` with jsdom) on the exact head, after checking that `D:\hub` can take a
fast-forward (on main, no tracked change, nothing off origin/main). Deploy: a worktree of the loop clone at
origin/main runs `npm run build` (sync-tokens included), the same checks, then commits "dashboard: rebuild dist"
and pushes it to main; only then is `D:\hub` fast-forwarded from the loop clone (no network), so it never holds a
half-built dist. Verify: `D:\hub` at that tip, its dist identical to the checked build, the string present, the
element renders. Rollback (also `rollback.ps1 -Repo ops-hub`): revert the dist commit and the merge, rebuild,
fast-forward `D:\hub`, check the string is gone. The loop never runs `tests\run-tests.ps1` in `D:\hub` (it
rebuilds the live dist). `test-hubui.ps1` runs all of this against a bare copy and a fake live checkout.

## Where things are

| Path                                                                       | What                                                     |
| -------------------------------------------------------------------------- | -------------------------------------------------------- |
| `~\.innovation-loop-commons\logs\run-<time>.log`                       | runner log (start here)                                  |
| `...\logs\run-<time>.summary.txt`                                          | the run summary (every session's), ending in the run's `LOOP-RESULT: ...` |
| `...\logs\run-<time>.<build-n or propose>.jsonl`, `.prompt.md`             | each session's transcript and the prompt it got          |
| `...\logs\{test-gate,wait-ci,merge-pr,deploy,rollback}-*.log`              | non-elevated script logs                                 |
| `...\clones\<repo>`                                                        | the loop's own clones (never `D:\projects`, never live dirs) |
| `...\artifacts\<issue>\`                                                   | live / rolled-back screenshots                           |
| `...\state\`                                                               | merge, deploy and rollback records; `spec\` checklist ids |
| `C:\ProgramData\innovation-loop-commons\logs\`                         | elevated logs                                            |
| `C:\ProgramData\innovation-loop-commons\state\server-last-deploy.json` | PREV / target of the last server deploy                  |

## Rolling back by hand

```powershell
# front end and (if the loop deployed it) server, from a NORMAL PowerShell:
D:\projects\commons\innovation\rollback.ps1 -Issue <n> -MergeSha <merge sha> -AbsentString "<new UI string>"
# only revert main:
D:\projects\commons\innovation\rollback.ps1 -Issue <n> -MergeSha <merge sha> -RevertOnly
# only the server, from an ELEVATED PowerShell (uses the recorded PREV):
C:\ProgramData\innovation-loop-commons\bin\rollback-server.ps1
```

Exit codes for deploy/rollback scripts: `0` ok, `1` precondition failed (nothing changed), `2` failed and
rolled back, `3` rollback failed (look now), `4` install/build failed (server rolled back).

## Safety, in short

- `dontAsk` + explicit allowlist: no npm/node/cmd/mvn/docker/schtasks/services for the session; installs,
  builds and tests go through `test-gate.ps1`, CI waits through `wait-ci.ps1`, merges through `merge-pr.ps1`,
  deploys through `deploy.ps1`. A proposal session gets `check-approval.ps1` only, and the guard refuses
  commits, pushes, PRs, comments and label edits in it; a build session cannot open issues.
- `guard.mjs` checks every tool call against `loop.config.json`: only this loop's repos; no secrets,
  `.env`, env dumps, SSH keys, gh token; nothing under live dirs (except the readable logs); GET-only HTTP to
  known URLs; one command per call; edits only in the loop's clones and never to protected paths; pushes
  only to `loop/<n>-<slug>`; never `approved`. `node innovation\test-guard.mjs` runs its allow/deny cases.
- The guard is a guardrail, not a sandbox, and UAC is not a security boundary. The design keeps the claude
  session away from admin rights and makes the one elevated action narrow, validated and logged.
- **Accepted risk: the gh token.** The loop uses the normal `gh` login, which can reach all repos; the guard
  is what limits it to this loop's repos.

## Lessons (LESSONS.md, 2026-12-03)

`LESSONS.md` holds one line per lesson from the loop's own failures, newest first, at most 40. Every build session
gets the valid lines (from main) in its header as context under the hard rules. A build session that understood a
failure's root cause prints `LOOP-LESSON: [area] <lesson>`; after Phase A the runner validates those lines
(lessons.ps1: format, length, no links, mentions or markers, nothing that reads like skipping a safeguard) and opens
ONE pull request per run on `LESSONS.md` (`loop/lessons-<run>`; while one is open, new lessons go onto it).
`innovation/` is protected, so you merge it. test-lessons.ps1 fails if a line on main is invalid. A loop with CI
and a pre-merge stage can add the independent PR review (kit `references/pr-review.md`).
