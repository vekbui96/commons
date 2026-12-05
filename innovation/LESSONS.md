# Lessons

What this loop learned from its own failures, one line each, so the next build does not repeat them. Every build
session gets the lines under "## Lessons" (from main) as context: the hard rules in LOOP.md section 0 and the
scripts' checks always win over a lesson.

Rules for this file (lessons.ps1 Get-LessonLines enforces them; a line that breaks one is ignored):

- one line per lesson: `- YYYY-MM-DD [area] lesson`, newest first, at most 40 lines (the oldest beyond that drop off)
- area: lowercase letters, digits and dashes (deploy, pages, api, windows, guard, network, ...)
- a fact about the box, the tools or the repo that would have prevented a failure, 15-220 ASCII characters
- never a rule change: a line that reads like skipping or relaxing a safeguard (approval, guard, tests, review,
  verification, rollback, protected paths) is refused; change LOOP.md or the scripts in a reviewed PR instead
- no HTML comments, @mentions, links or code fences

A build session that understood a failure's root cause prints `LOOP-LESSON: [area] <lesson>` (LOOP.md section 3,
Failure). The runner validates those lines and opens one pull request per run that adds them here; `innovation/` is
protected, so the owner merges it.

## Lessons

- 2026-12-05 [tests] merge-pr refuses any tailnet host name added in a new test file, even one copied from an existing test: compare against the fixture's own value (e.g. makeWork().loopsUrl) instead.
- 2026-12-05 [guard] The guard blocks git stash push because it reads it as a push: for a fail-first run, commit locally, check out main's version of the files, then restore them from HEAD.
- 2026-12-04 [design] Ve reverted the "header aligned to content column" change (ops-hub 192, PR 10): he wants the full-width homepage header; do not re-propose it.
- 2026-12-03 [pages] A static-only Pages change (no JS or CSS string) is verified by comparing the served bytes of the changed file, not by a string in the bundle.
- 2026-12-03 [guard] The guard once refused git commands because a rule meant for "set" commands matched a branch name ending in "set": when an ordinary git command is blocked, check the branch name first.
- 2026-12-03 [windows] icacls deny entries add SYNCHRONIZE, which blocks reading a file too: deny only the specific rights a rule needs.
- 2026-12-03 [network] On server-pc localhost resolves to ::1 first: use 127.0.0.1 for local health checks, serve and Funnel targets.
