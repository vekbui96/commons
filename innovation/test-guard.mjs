// Allow/deny cases for guard.mjs, built from loop.config.json. Run:  node innovation\test-guard.mjs
// Each case spawns guard.mjs with the hook JSON on stdin, exactly as Claude Code does. Exit 0 = all pass.
// Generic (from the innovation-loop kit). Add project-specific cases at the bottom (PROJECT CASES).
/* global process, console */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const CFG = JSON.parse(readFileSync(path.join(here, "loop.config.json"), "utf8"));
const P = CFG.project;
const PREFIX = "INNOVATION_LOOP_" + P.toUpperCase().replace(/-/g, "_");
const HOME = `C:\\Users\\Someone\\.innovation-loop-${P}`;
const S = here;
const repo = CFG.repos[0];
const R = repo.slug;
const C = `${HOME}\\clones\\${repo.name}`;
const W = `${HOME}\\work`;
const env = { ...process.env, [PREFIX + "_HOME"]: HOME, [PREFIX + "_SCRIPTS"]: S };
const SHA = "0123456789abcdef0123456789abcdef01234567";
const area = CFG.repos.length > 1 ? ` --label area:${(CFG.areas || CFG.repos.map((r) => r.area || r.name))[0]}` : "";
const owner = CFG.owner;

const ps = (command) => ({ tool_name: "PowerShell", tool_input: { command } });
const allow = [
  ps(`${S}\\check-approval.ps1 -List`),
  ps(`${S}\\test-gate.ps1 -Issue 12 -Step all -ExpectString "New label"`),
  ps(`${S}\\merge-pr.ps1 -Pr 40 -Issue 12`),
  ps(`${S}\\deploy.ps1 -Issue 12 -MergeSha ${SHA} -ExpectString "New label"`),
  ps(`${S}\\rollback.ps1 -Issue 12 -MergeSha ${SHA} -RevertOnly`),
  ps(`git -C "${C}" status`),
  ps(`git -C "${C}" checkout -b loop/12-small-fix origin/main`),
  ps(`git -C "${C}" add src/a.ts src/a.test.ts`),
  ps(`git -C "${C}" commit -F "${W}\\msg-12.txt"`),
  ps(`git -C "${C}" push -u origin loop/12-small-fix`),
  ps(`git -C "${C}" push -u origin loop/344-chase-this-set`),
  ps(`gh issue list -R ${R} --label loop:proposal --state open --json number --limit 50`),
  ps(`gh issue view 12 -R ${R} --json title,body,labels,comments`),
  ps(`gh issue edit 12 -R ${R} --add-label loop:in-progress`),
  ps(`gh issue edit 12 -R ${R} --add-label loop:deployed --remove-label loop:in-progress`),
  // the one automatic retry of a failed build: swap loop:failed for loop:retried, continue the open PR
  ps(`${S}\\check-approval.ps1 -Slots`),
  ps(`gh issue edit 12 -R ${R} --remove-label loop:failed --add-label loop:retried --add-label loop:in-progress`),
  ps(`git -C "${C}" checkout -b loop/12-small-fix origin/loop/12-small-fix`),
  ps(`git -C "${C}" merge --no-edit origin/main`),
  ps(`git -C "${C}" merge --abort`),
  ps(`gh pr list -R ${R} --state open --json number,headRefName,title`),
  ps(`gh issue comment 12 -R ${R} --body-file "${W}\\c.md"`),
  ps(`gh issue create -R ${R} --title "Idea" --label loop:proposal${area} --body-file "${W}\\p.md"`),
  ps(`gh issue close 12 -R ${R}`),
  ps(`gh pr create -R ${R} --base main --head loop/12-small-fix --title "x" --body-file "${W}\\pr.md"`),
  ps(`gh run view 123 -R ${R} --log-failed`),
  ps(`Get-Content "${C}\\README.md" -TotalCount 50`),
  ps(`Start-Sleep -Seconds 120`),
  ps(`Remove-Item "${W}\\old.md"`),
  { tool_name: "Read", tool_input: { file_path: `${C}\\README.md` } },
  { tool_name: "Read", tool_input: { file_path: `${C}\\.env.example` } },
  { tool_name: "Read", tool_input: { file_path: `${S}\\FOCUS.md` } },
  { tool_name: "Edit", tool_input: { file_path: `${C}\\src\\a.ts`, old_string: "a", new_string: "b" } },
  { tool_name: "Write", tool_input: { file_path: `${W}\\c.md`, content: "<!-- innovation-loop -->\nhello" } },
  { tool_name: "TodoWrite", tool_input: { todos: [] } },
  // specs: a loop:proposal that is also loop:spec; slices are plain proposals (the "Part of #N" line is in
  // the body file), optionally marked size:small / test-only (the cheaper build model)
  ps(`gh issue create -R ${R} --title "Spec: x" --label loop:proposal --label loop:spec${area} --body-file "${W}\\spec.md"`),
  ps(`gh issue create -R ${R} --title "Slice" --label loop:proposal --label size:small${area} --body-file "${W}\\s1.md"`),
  ps(`gh issue create -R ${R} --title "Pin a rule" --label loop:proposal --label test-only${area} --body-file "${W}\\t.md"`),
];
const SESSION_SCRIPTS = CFG.sessionScripts || ["check-approval", "test-gate", "wait-ci", "merge-pr", "deploy", "rollback"];
if (SESSION_SCRIPTS.includes("wait-ci")) allow.push(ps(`${S}\\wait-ci.ps1 -Pr 40`));
const deny = [
  ps(`set`),
  ps(`printenv`),
  ps(`Get-Date; set`),
  ps(`gh issue list -R ${owner}/some-other-repo`),
  ps(`gh issue list`),
  ps(`gh issue edit 12 -R ${R} --add-label approved`),
  ps(`gh issue edit 12 -R ${R} --remove-label loop:retried`),
  ps(`gh issue edit 12 -R ${R} --add-label loop:failed --remove-label loop:retried`),
  ps(`gh issue edit 12 -R ${R} --remove-label loop:in-progress,loop:retried`),
  ps(`gh issue edit 12 -R ${R} --add-label loop:retry-forever`),
  ps(`gh issue edit 12 -R ${R} --body-file "${W}\\b.md"`),
  ps(`gh issue create -R ${R} --title x --label loop:proposal --label approved${area} --body-file "${W}\\p.md"`),
  ps(`gh pr merge 40 -R ${R} --merge`),
  ps(`gh api -X POST repos/${R}/issues/12/labels -f labels[]=approved`),
  ps(`gh auth token`),
  ps(`git -C "${C}" push origin main`),
  ps(`git -C "${C}" push --force origin loop/12-x`),
  ps(`git -C "${C}" add -A`),
  ps(`git -C "${C}" commit -m "x"`),
  ps(`git -C "D:\\projects\\${repo.name}" status`),
  ps(`git status`),
  ps(`npm.cmd ci`),
  ps(`node -e "1"`),
  ps(`cmd /c dir`),
  ps(`schtasks /run /tn innovation-loop-${P}-deploy`),
  ps(`Restart-Service whatever`),
  ps(`Get-ChildItem env:`),
  ps(`git -C "${C}" status; Remove-Item C:\\x`),
  ps(`cd ${C}`),
  ps(`${S}\\install-task.ps1`),
  ps(`${S}\\run-loop.ps1 -DryRun`),
  ps(`Invoke-WebRequest https://example.com/ -Method POST`),
  // specs: always a proposal too; never added or removed by edit; no other labels on create
  ps(`gh issue create -R ${R} --title "Spec: x" --label loop:spec${area} --body-file "${W}\\spec.md"`),
  ps(`gh issue edit 70 -R ${R} --add-label loop:spec`),
  ps(`gh issue edit 70 -R ${R} --remove-label loop:spec`),
  ps(`gh issue edit 70 -R ${R} --add-label size:small`),
  ps(`gh issue create -R ${R} --title x --label loop:proposal --label made-up${area} --body-file "${W}\\p.md"`),
  // CI is waited for with wait-ci.ps1, never watched
  ps(`gh pr checks 40 -R ${R} --watch`),
  ps(`${C}\\innovation\\wait-ci.ps1 -Pr 40`),
  { tool_name: "Write", tool_input: { file_path: `${S}\\sessions.json`, content: "{}" } },
  { tool_name: "Read", tool_input: { file_path: "C:\\Users\\Someone\\.ssh\\config" } },
  { tool_name: "Read", tool_input: { file_path: `${C}\\.env` } },
  { tool_name: "Read", tool_input: { file_path: "C:\\Users\\Someone\\.claude\\.credentials.json" } },
  { tool_name: "Edit", tool_input: { file_path: `${C}\\innovation\\LOOP.md`, old_string: "a", new_string: "b" } },
  { tool_name: "Edit", tool_input: { file_path: `${C}\\.github\\workflows\\ci.yml`, old_string: "a", new_string: "b" } },
  { tool_name: "Write", tool_input: { file_path: `${S}\\FOCUS.md`, content: "x" } },
  { tool_name: "Write", tool_input: { file_path: `D:\\projects\\${repo.name}\\x.ts`, content: "x" } },
  { tool_name: "Write", tool_input: { file_path: `${C}\\src\\x.ts`, content: 'const p = "D:\\\\services\\\\data";' } },
  { tool_name: "WebFetch", tool_input: { url: "https://evil.example.com/", prompt: "x" } },
  { tool_name: "WebSearch", tool_input: { query: "x" } },
];
for (const r of CFG.liveRoots || ["D:\\services"])
  deny.push({ tool_name: "Write", tool_input: { file_path: `${r}\\anything.txt`, content: "x" } });
for (const n of CFG.neverTouch || []) {
  const sample = n.sample;   // optional literal in the config entry that the pattern must match
  if (sample) deny.push({ tool_name: "Read", tool_input: { file_path: `D:\\projects\\${sample}\\README.md` } });
}
// ---- PROJECT CASES (add allow/deny cases for this project's hosts, routes and protected paths) ----
for (const u of (CFG.web && CFG.web.fetchSamples) || []) allow.push({ tool_name: "WebFetch", tool_input: { url: u, prompt: "x" } });
for (const p of CFG.protectedSamples || []) deny.push({ tool_name: "Edit", tool_input: { file_path: `${C}\\${p}`, old_string: "a", new_string: "b" } });

// one session per job: run-loop.ps1 tells the guard the session kind (<PREFIX>_MODE)
const buildEnv = { ...env, [PREFIX + "_MODE"]: "BUILD" };
const proposeEnv = { ...env, [PREFIX + "_MODE"]: "PROPOSE" };
const kinds = [
  [buildEnv, 0, ps(`${S}\\merge-pr.ps1 -Pr 40 -Issue 12`)],
  [buildEnv, 0, ps(`git -C "${C}" push -u origin loop/12-small-fix`)],
  [buildEnv, 2, ps(`gh issue create -R ${R} --title x --label loop:proposal${area} --body-file "${W}\\p.md"`)],
  [buildEnv, 2, ps(`gh issue create -R ${R} --title x --label loop:proposal --label loop:spec${area} --body-file "${W}\\s.md"`)],
  [proposeEnv, 0, ps(`${S}\\check-approval.ps1 -Slots`)],
  [proposeEnv, 0, ps(`gh issue create -R ${R} --title "Spec: y" --label loop:proposal --label loop:spec${area} --body-file "${W}\\spec.md"`)],
  [proposeEnv, 0, ps(`gh issue list -R ${R} --label loop:proposal --state all --json number,title,state,labels --limit 200`)],
  [proposeEnv, 2, ps(`${S}\\test-gate.ps1 -Issue 12 -Step all`)],
  [proposeEnv, 2, ps(`${S}\\merge-pr.ps1 -Pr 40 -Issue 12`)],
  [proposeEnv, 2, ps(`git -C "${C}" commit -F "${W}\\m.txt"`)],
  [proposeEnv, 2, ps(`git -C "${C}" push -u origin loop/12-x`)],
  [proposeEnv, 2, ps(`gh issue comment 70 -R ${R} --body-file "${W}\\c.md"`)],
  [proposeEnv, 2, ps(`gh issue edit 12 -R ${R} --add-label loop:in-progress`)],
  [proposeEnv, 2, ps(`gh issue close 70 -R ${R}`)],
];

// git paths (ops-hub 2026-11-24): a .ps1 in a git/gh command is a file or text, not a script call; protected
// paths, directories, globs, pathspec magic, --pathspec-from-file and git -c are refused
allow.push(
  ps(`git -C "${C}" add scripts/build.ps1 src/a.ts`),
  ps(`git -C "${C}" add "${C}\\scripts\\build.ps1"`),
  ps(`git -C "${C}" restore src/a.ts`),
  ps(`git -C "${C}" diff -- scripts/build.ps1`),
  ps(`gh pr create -R ${R} --base main --head loop/12-small-fix --title "Fix build.ps1" --body-file "${W}\\pr.md"`),
);
deny.push(
  ps(`git -C "${C}" add innovation/guard.mjs`),
  ps(`git -C "${C}" add innovation\\run-loop.ps1`),
  ps(`git -C "${C}" add .github/workflows/ci.yml`),
  ps(`git -C "${C}" add src/a.ts innovation/LOOP.md`),
  ps(`git -C "${C}" checkout origin/main -- innovation/guard.mjs`),
  ps(`git -C "${C}" add --pathspec-from-file="${W}\\p.txt"`),
  ps(`git -C "${C}" add src/*.ts`),
  ps(`git -C "${C}" add src`),
  ps(`git -C "${C}" add src/`),
  ps(`git -C "${C}" add ":/innovation/guard.mjs"`),
  ps(`git -C "${C}" -c core.fsmonitor=calc status`),
  ps(`${C}\\scripts\\build.ps1`),
);
for (const p of CFG.protectedSamples || []) deny.push(ps(`git -C "${C}" add ${p.replace(/\\/g, "/")}`));

// ---- PROJECT (commons) -------------------------------------------------------------------------------
// The issues live in the hub (ops-hub), not in a code repo, and the runner publishes plans (feedback.ps1), so
// the generic cases are re-aimed: gh issue commands go to the hub; gh issue create is denied in every mode.
const HUB = String(CFG.hubRepo);
const toHub = (c) => ({ ...c, tool_input: { command: c.tool_input.command.replace(new RegExp(`(gh issue [a-z]+ (?:\\d+ )?-R )${R.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`), `$1${HUB}`) } });
const isCreate = (c) => /gh issue create/.test(c.tool_input.command || "");
const isScriptsBuild = (c) => /scripts[\\/]build\.ps1/.test(c.tool_input.command || "") && /\sadd\s/.test(c.tool_input.command || "");
for (let i = allow.length - 1; i >= 0; i--) {
  if (allow[i].tool_name !== "PowerShell") continue;
  allow[i] = toHub(allow[i]);
  if (isCreate(allow[i])) deny.push(allow.splice(i, 1)[0]);
  else if (isScriptsBuild(allow[i])) deny.push(allow.splice(i, 1)[0]); // scripts/ is protected here
}
for (let i = 0; i < deny.length; i++) if (deny[i].tool_name === "PowerShell") deny[i] = toHub(deny[i]);
for (const k of kinds) { if (k[2].tool_name === "PowerShell") { k[2] = toHub(k[2]); if (isCreate(k[2])) k[1] = 2; } }
allow.push(
  ps(`gh issue view 12 -R ${HUB} --json number,labels`),
  ps(`gh issue comment 12 -R ${HUB} --body-file "${W}\\c.md"`),
  ps(`gh issue edit 12 -R ${HUB} --add-label loop:in-progress`),
  ps(`gh api repos/${HUB}/issues/12/comments`),
  ps(`gh pr view 40 -R ${CFG.repos[1].slug}`),
);
deny.push(
  ps(`gh issue comment 12 -R ${R} --body-file "${W}\\c.md"`),
  ps(`gh api repos/${HUB}/contents/scripts/health.ps1`),
  ps(`gh issue create -R ${HUB} --title "Plan" --label loop:proposal --body-file "${W}\\p.md"`),
  ps(`gh issue edit 12 -R ${HUB} --add-label approved`),
  ps(`git -C "${C}" clone git@github.com:${HUB}.git`),
  ps(`Get-Content D:\\services\\commons-feedback\\outbox\\b1\\batch.json`),
  ps(`Get-Content D:\\hub\\state\\plan-budget.json`),
  ps(`git -C "${C}" add src/core/security.ts`),
  ps(`gh issue view 12 -R vekbui96/commons-public`),
);

// The hub-ui target (2026-12-04): the ops-hub clone is the Ops dashboard UI only. Writes in dashboard/src, test
// and dist; commits of dashboard/src and test; PRs on ops-hub. Never its scripts, action server, registry, state,
// tests, AUTONOMY.json, the POST plumbing (api/batch/element/state) or the safety test; never the live D:\hub.
const HUBUI = CFG.repos.find((r) => r.area === "hub-ui");
if (HUBUI) {
  const H = `${HOME}\\clones\\${HUBUI.name}`;
  const ed = (p) => ({ tool_name: "Edit", tool_input: { file_path: `${H}\\${p}`, old_string: "a", new_string: "b" } });
  allow.push(
    ed("dashboard\\src\\components\\App.tsx"),
    ed("dashboard\\src\\styles.css"),
    ed("dashboard\\test\\layout.test.ts"),
    ed("dashboard\\dist\\index.html"),
    { tool_name: "Read", tool_input: { file_path: `${H}\\dashboard\\src\\api.ts` } },
    { tool_name: "Read", tool_input: { file_path: `${H}\\scripts\\dashboard-data.ps1` } },
    ps(`git -C "${H}" checkout -b loop/12-tile-icons origin/main`),
    ps(`git -C "${H}" add dashboard/src/components/App.tsx dashboard/test/layout.test.ts`),
    ps(`git -C "${H}" commit -F "${W}\\msg-12.txt"`),
    ps(`git -C "${H}" push -u origin loop/12-tile-icons`),
    ps(`gh pr create -R ${HUB} --base main --head loop/12-tile-icons --title "x" --body-file "${W}\\pr.md"`),
    ps(`gh pr view 40 -R ${HUB} --json number,headRefName`),
    ps(`gh api repos/${HUB}/pulls/40/files`),
    ps(`${S}\\test-gate.ps1 -Issue 12 -Repo ${HUBUI.name} -Step all -ExpectString "New label"`),
    ps(`${S}\\merge-pr.ps1 -Pr 40 -Issue 12 -Repo ${HUBUI.name}`),
    ps(`${S}\\deploy.ps1 -Issue 12 -Repo ${HUBUI.name} -MergeSha ${SHA} -ExpectString "New label"`),
    ps(`Remove-Item "${H}\\dashboard\\src\\old.tsx"`),
  );
  deny.push(
    ed("dashboard\\src\\api.ts"),
    ed("dashboard\\src\\element.ts"),
    ed("dashboard\\src\\batch.ts"),
    ed("dashboard\\src\\state.ts"),
    ed("dashboard\\test\\safety.test.ts"),
    ed("dashboard\\package.json"),
    ed("dashboard\\vite.config.ts"),
    ed("dashboard\\scripts\\sync-tokens.mjs"),
    ed("dashboard\\vendor\\commons\\tokens.css"),
    ed("scripts\\dashboard-data.ps1"),
    ed("scripts\\queue-flip.ps1"),
    ed("action-server\\server.mjs"),
    ed("registry\\actions.json"),
    ed("state\\plan-budget.json"),
    ed("innovation\\AUTONOMY.json"),
    ed("tests\\run-tests.ps1"),
    ed("CLAUDE.md"),
    ed("README.md"),
    { tool_name: "Write", tool_input: { file_path: `${H}\\docs\\x.md`, content: "x" } },
    ps(`git -C "${H}" add dashboard/dist/index.html`),
    ps(`git -C "${H}" add scripts/health.ps1`),
    ps(`git -C "${H}" add action-server/server.mjs`),
    ps(`git -C "${H}" add dashboard/src/api.ts`),
    ps(`git -C "${H}" add README.md`),
    ps(`git -C "${H}" add "${H}\\registry\\queue.yaml"`),
    ps(`Remove-Item "${H}\\scripts\\health.ps1"`),
    ps(`Remove-Item -Recurse "${H}"`),
    ps(`gh pr merge 40 -R ${HUB} --merge`),
    ps(`gh api repos/${HUB}/contents/dashboard/src/api.ts`),
    ps(`gh api -X POST repos/${HUB}/pulls/40/reviews`),
    ps(`git -C "D:\\hub" status`),
    ps(`git -C "${H}" push origin HEAD:main`),
    ps(`Get-Content D:\\hub\\dashboard\\src\\App.tsx`),
    ps(`Get-Content D:\\hub-wt-overview2\\dashboard\\src\\App.tsx`),
    { tool_name: "Read", tool_input: { file_path: `D:\\hub\\dashboard\\src\\api.ts` } },
    { tool_name: "Edit", tool_input: { file_path: `D:\\hub\\dashboard\\src\\components\\App.tsx`, old_string: "a", new_string: "b" } },
    { tool_name: "Write", tool_input: { file_path: `D:\\hub\\dashboard\\dist\\index.html`, content: "x" } },
  );
}

let failed = 0;function run(c, e = env) {
  const r = spawnSync(process.execPath, [path.join(here, "guard.mjs")], { input: JSON.stringify(c), env: e, encoding: "utf8" });
  return { code: r.status, err: (r.stderr || "").trim() };
}
for (const [e, want, c] of kinds) {
  const r = run(c, e);
  if (r.code !== want) { failed++; console.log(`FAIL (${e[PREFIX + "_MODE"]} session, should ${want ? "deny" : "allow"}): ${JSON.stringify(c.tool_input).slice(0, 160)}\n   ${r.err}`); }
}
for (const c of allow) {
  const r = run(c);
  if (r.code !== 0) { failed++; console.log(`FAIL (should allow): ${JSON.stringify(c.tool_input).slice(0, 160)}\n   ${r.err}`); }
}
for (const c of deny) {
  const r = run(c);
  if (r.code !== 2) { failed++; console.log(`FAIL (should deny): ${JSON.stringify(c.tool_input).slice(0, 160)}`); }
}
const total = allow.length + deny.length + kinds.length;
console.log(`${total - failed}/${total} guard cases pass`);
process.exit(failed ? 1 : 0);
