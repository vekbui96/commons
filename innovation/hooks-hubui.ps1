# PROJECT (commons): the hub-ui target, NON-elevated. Dot-sourced by hooks.ps1 (so by test-gate, merge-pr, deploy and
# rollback). Loop-owned, not a kit file. Keep it PowerShell 5.1 and ASCII.
#
# Since 2026-12-04 (Ve) the Commons loop also builds Live feedback about Ops: the ops hub dashboard UI, the
# <ops-hub> custom element in vekbui96/ops-hub dashboard/ (served on :8444 and to the private Commons Ops tab as
# /ops/embed/v1.js, both straight from D:\hub\dashboard\dist). ONLY that UI: the hub's oversight machinery (scripts,
# action server, registry, state, queue, auto-approve, AUTONOMY.json, health / budget) is out of reach (guard
# allowPaths/writePaths + protectedPaths + the dashboard merge-line rules), and a control that can POST is Manual.
#
#   gate    dashboard: npm ci, npm run verify (typecheck + build + vitest incl. safety.test.ts), the hub suite's dist
#           checks (Test-HubDist, ported from tests\run-tests.ps1) and a headless load of the built element
#           (hubui-load.mjs). Always in a loop clone or worktree; the build output is put back afterwards.
#           (tests\run-tests.ps1 run from D:\hub rebuilds the LIVE dist, so the loop never runs it there.)
#   merge   no CI on ops-hub: merge-pr.ps1 runs repos[].localGate on the exact head; before merging, D:\hub must be
#           deployable (Test-HubUiDeployable: on main, no tracked changes, nothing that is not on origin/main).
#   deploy  in a worktree of the loop clone at origin/main (contains the merge): npm ci, npm run build, checks, then
#           commit the rebuilt dashboard/dist (+ the synced Commons tokens) as "dashboard: rebuild dist" and push it
#           to main, the same steps the agents use. Only then is D:\hub fast-forwarded, from the loop clone (no
#           network, no credentials), so D:\hub never holds a half-built dist.
#   verify  D:\hub at the pushed tip, its dist identical to the one built and checked, Test-HubDist, headless load
#           with the ExpectString.
#   rollback  Invoke-RevertOnMain below overrides the kit's for the ops-hub clone only: revert the dist commit and
#           the merge on main, rebuild (commit only if the build differs), fast-forward D:\hub, verify AbsentString gone.

$script:HubUiRepo = "$(Get-Cfg 'hubUi.repo' '')"
$script:HubUiLive = "$(Get-Cfg 'hubUi.liveCheckout' '')"
$script:HubUiDash = "$(Get-Cfg 'hubUi.dashboardDir' 'dashboard')"
$script:HubUiOutputs = @(Get-Cfg 'hubUi.buildOutputs' @('dashboard/dist'))

function Test-IsHubUiRepo { param([string]$RepoName) return [bool]($script:HubUiRepo -and $RepoName -eq $script:HubUiRepo) }

# repos[].allowPaths: the only paths a PR may change in that repo (null = allowed).
function Test-RepoAllowedPath {
    param([string]$RepoName, [string]$Path)
    $cfg = $null; try { $cfg = Get-RepoCfg $RepoName } catch { return "unknown repo $RepoName" }
    $allow = @($cfg.allowPaths | Where-Object { $_ })
    if ($allow.Count -eq 0) { return $null }
    $p = $Path.Replace('\', '/')
    foreach ($re in $allow) { if ($p -match $re) { return $null } }
    return "$p is outside what the loop may change in $RepoName ($($allow -join ', ')): manual / needs Ve"
}

# A dashboard file that ships in the build (needs -ExpectString at deploy): dashboard/src, not tests.
function Test-IsHubUiShippedFile {
    param([string]$Path)
    $p = $Path.Replace('\', '/')
    return ($p -match "^$([regex]::Escape($script:HubUiDash))/src/" -and $p -notmatch '\.test\.[jt]sx?$')
}

function Invoke-HubGit {
    # git in the live checkout (D:\hub). safe.directory on the command line: the reduced token is not its owner.
    param([string[]]$Arguments, [switch]$AllowFail, [switch]$Quiet)
    $safe = $script:HubUiLive.Replace('\', '/')
    return Invoke-Native -File 'git' -Arguments (@('-c', "safe.directory=$safe", '-C', $script:HubUiLive) + $Arguments) -AllowFail:$AllowFail -Quiet:$Quiet
}
function Get-HubHead { return ((Invoke-HubGit -Arguments @('rev-parse', 'HEAD') -Quiet).Output | Where-Object { $_ -match '^[0-9a-f]{40}$' } | Select-Object -Last 1) }

# The hub suite's dist checks (tests\run-tests.ps1 "dashboard dist"), read from a built dist. $null or the reason.
function Test-HubDist {
    param([string]$Dist)
    $idx = Join-Path $Dist 'index.html'
    if (-not (Test-Path -LiteralPath $idx)) { return 'dist\index.html missing' }
    $h = [IO.File]::ReadAllText($idx)
    if ($h -notmatch '<ops-hub api-base="api"></ops-hub>' -or $h -match '(src|href)="(https?:)?//') { return 'dist index.html must mount <ops-hub api-base="api"> and load only relative files' }
    $ld = Join-Path $Dist 'embed\v1.js'
    if (-not (Test-Path -LiteralPath $ld) -or [IO.File]::ReadAllText($ld) -notmatch "export \* from '\.\./assets/ops-hub-[A-Za-z0-9_-]+\.js'") { return 'dist embed\v1.js must re-export the hashed bundle' }
    $files = @(Get-ChildItem -LiteralPath $Dist -Recurse -File)
    $text = @($files | Where-Object { $_.Extension -in '.js', '.css', '.html', '.json', '.svg' })
    $all = ($text | ForEach-Object { [IO.File]::ReadAllText($_.FullName) }) -join "`n"
    # the allowed hosts come from the hub's own dist test (dashboard\test\dist.test.ts, next to dist): its one tailnet
    # name never appears in this public repo. Missing file: only the SVG namespace (stricter).
    $allowed = @('www.w3.org')
    $dt = Join-Path (Split-Path -Parent $Dist) 'test\dist.test.ts'
    if (Test-Path -LiteralPath $dt) { $sm = [regex]::Match([IO.File]::ReadAllText($dt), 'const allowed = new Set\(\[([^\]]+)\]\)'); if ($sm.Success) { $allowed = @([regex]::Matches($sm.Groups[1].Value, "'([A-Za-z0-9.-]+)'") | ForEach-Object { $_.Groups[1].Value }) } }
    $hosts = @([regex]::Matches($all, '(?:https?:)?//([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique | Where-Object { $allowed -notcontains $_ })
    if ($text.Count -lt 5 -or $hosts.Count -gt 0) { return "dist talks to external hosts ($($hosts -join ', '))" }
    if ($all -match '(?i)approve[\s-]*all' -or $all -match 'window\.confirm|[^.\w]confirm\(') { return 'dist has approve-all or a confirm() dialog' }
    if ($all -match 'history\.(pushState|replaceState|back|go)\b|location\.(assign|replace|reload)\(|location\.href\s*=') { return 'dist writes history or navigates the page' }
    $ta = [regex]::Matches($all, '\("textarea",\{').Count
    if ($all -notmatch 'not-valuable' -or $all -notmatch 'wrong-direction' -or $all -match 'Reason: ' -or $ta -ne 1 -or $all -match '\("(input|select)",\{' -or $all -match '<textarea') { return "dist: Reject must send a reason code and there must be exactly one note box (found $ta)" }
    if (@($files | Where-Object { $_.Name -in 'data.json', 'proposals.json' -or $_.Extension -eq '.map' }).Count) { return 'dist ships data files or source maps' }
    return $null
}

# Headless load of a built dist (hubui-load.mjs, jsdom from $DashWithModules). $null or the reason.
function Test-HubUiLoad {
    param([string]$DashWithModules, [string]$Dist, [string]$ExpectString = '', [string]$AbsentString = '')
    $e = $(if ($ExpectString) { $ExpectString } else { '-' }); $a = $(if ($AbsentString) { $AbsentString } else { '-' })   # PS 5.1 drops empty arguments
    $r = Invoke-Native -File $script:NodeExe -Arguments @((Join-Path $PSScriptRoot 'hubui-load.mjs'), $DashWithModules, $Dist, $e, $a) -AllowFail -Quiet
    $line = "$(@($r.Output) | Select-Object -Last 1)"
    Write-Log "headless load: exit $($r.Code) $line"
    if ($r.Code -ne 0) { return "headless load of the built <ops-hub> failed (exit $($r.Code)): $line" }
    return $null
}

# Put the gate's build output back (dist and the synced tokens are committed; a gate must leave the tree as it was).
function Restore-HubBuildOutputs {
    param([string]$RepoPath)
    $null = Invoke-Git -Repo $RepoPath -Arguments (@('checkout', '--') + $script:HubUiOutputs) -AllowFail -Quiet
    $null = Invoke-Git -Repo $RepoPath -Arguments (@('clean', '-fdq', '--') + $script:HubUiOutputs) -AllowFail -Quiet
}

# hooks.ps1 Invoke-TestStep delegates here for the hub-ui repo. $RepoPath: the clone (or merge-gate worktree) root.
function Invoke-HubUiTestStep {
    param([string]$Step, [string]$RepoPath, [string]$ExpectString, [string]$UnitFilter)
    $npm = $script:NpmCmd
    $dash = Join-Path $RepoPath $script:HubUiDash
    $env:TEMP = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()); $env:TMP = $env:TEMP
    $env:NO_COLOR = '1'
    switch ($Step) {
        'install' {
            $r = Invoke-Native -File $npm -Arguments @('ci', '--no-audit', '--no-fund') -WorkDir $dash -AllowFail -Quiet
            if ($r.Code -ne 0) { return "npm ci failed in dashboard (exit $($r.Code)); package.json and the lockfile must agree" }
        }
        'format' { Write-Log 'dashboard has no formatter step (typecheck and tests run in verify)' }
        'verify' {
            # typecheck + build + vitest (incl. safety.test.ts, rule 9: no button outside the allowlist can POST),
            # retried ONCE on a failure (both results logged), then the hub suite's dist checks on the fresh build.
            $r = $null; $tail = @()
            try {
                foreach ($attempt in 1, 2) {
                    $r = Invoke-Native -File $npm -Arguments @('run', 'verify') -WorkDir $dash -AllowFail -Quiet
                    $out = @($r.Output | ForEach-Object { $_ -replace '\x1b\[[0-9;]*m', '' })
                    $tail = @($out | Where-Object { $_ -match 'Tests\s+\d|Test Files|FAIL|error TS|safety\.test' } | Select-Object -Last 10)
                    foreach ($t in $tail) { Write-Log "  [$attempt] $t" }
                    if ($r.Code -eq 0) { break }
                    if ($attempt -eq 1) { Write-Log "dashboard verify failed once (exit $($r.Code)); retrying once to rule out a timing flake" 'WARN' }
                }
                if ($r.Code -ne 0) { return ("dashboard verify failed twice (exit $($r.Code)): " + (($tail | Select-Object -Last 4) -join ' | ')) }
                $all = ($r.Output -join "`n") -replace '\x1b\[[0-9;]*m', ''
                $vs = [regex]::Match($all, 'test/safety\.test\.ts \((\d+) tests?')
                if (-not $vs.Success -or [int]$vs.Groups[1].Value -lt 30) { return 'the dashboard safety rules (test/safety.test.ts, 30+ tests) did not run' }
                if ($all -match 'Tests\s+\d+ failed') { return 'dashboard tests failed' }
                $d = Test-HubDist -Dist (Join-Path $dash 'dist')
                if ($d) { return $d }
            } finally { Restore-HubBuildOutputs -RepoPath $RepoPath }
        }
        'unit' {
            if (-not $UnitFilter -or $UnitFilter -notmatch '^[A-Za-z0-9_./\\-]+$') { return '-UnitFilter <path to a dashboard test file> is required (letters, digits, . / \ _ - only)' }
            $f = ($UnitFilter -replace '\\', '/') -replace "^$([regex]::Escape($script:HubUiDash))/", ''
            $r = Invoke-Native -File $npm -Arguments @('exec', '--', 'vitest', 'run', $f) -WorkDir $dash -AllowFail -Quiet
            foreach ($t in @($r.Output | Select-Object -Last 25)) { Write-Log "  $t" }
            if ($r.Code -ne 0) { return "unit run $f failed (exit $($r.Code))" }
        }
        'build' {
            try {
                $r = Invoke-Native -File $npm -Arguments @('run', 'build') -WorkDir $dash -AllowFail -Quiet
                if ($r.Code -ne 0) { return ("dashboard build failed (exit $($r.Code)): " + (($r.Output | Select-Object -Last 6) -join ' | ')) }
                $dist = Join-Path $dash 'dist'
                $d = Test-HubDist -Dist $dist
                if ($d) { return $d }
                $l = Test-HubUiLoad -DashWithModules $dash -Dist $dist -ExpectString $ExpectString
                if ($l) { return $l }
            } finally { Restore-HubBuildOutputs -RepoPath $RepoPath }
        }
        'e2e' { return 'e2e is not configured for the ops hub dashboard' }
        default { return "unknown step $Step" }
    }
    return $null
}

# D:\hub must take a fast-forward: on main, no tracked change, HEAD already on origin/main (the loop clone's view,
# fetched by the caller). $null or the reason (nothing changed).
function Test-HubUiDeployable {
    param([string]$Clone = '')
    if (-not $script:HubUiLive -or -not (Test-Path -LiteralPath (Join-Path $script:HubUiLive '.git'))) { return "the live hub checkout $($script:HubUiLive) is missing" }
    if (-not $Clone) { $Clone = Get-ClonePath $script:HubUiRepo }
    $br = "$((Invoke-HubGit -Arguments @('rev-parse', '--abbrev-ref', 'HEAD') -AllowFail -Quiet).Output | Select-Object -Last 1)".Trim()
    if ($br -ne 'main') { return "$($script:HubUiLive) is on '$br', not main (someone is working there): needs Ve" }
    $st = Invoke-HubGit -Arguments @('status', '--porcelain', '--untracked-files=no') -AllowFail -Quiet
    if ($st.Code -ne 0) { return "git status failed in $($script:HubUiLive)" }
    $dirty = @($st.Output | Where-Object { "$_".Trim() })
    if ($dirty.Count) { return "$($script:HubUiLive) has uncommitted changes to tracked files ($((@($dirty) | Select-Object -First 3) -join '; ')): needs Ve" }
    $head = Get-HubHead
    if (-not $head) { return "cannot read $($script:HubUiLive) HEAD" }
    $anc = Invoke-Git -Repo $Clone -Arguments @('merge-base', '--is-ancestor', $head, 'origin/main') -AllowFail -Quiet
    if ($anc.Code -ne 0) { return "$($script:HubUiLive) HEAD $($head.Substring(0,7)) is not on origin/main (local commits?): needs Ve" }
    return $null
}

# Fast-forward D:\hub to $Tip from the loop clone (its origin/main, just pushed). Throws on failure.
function Sync-HubLive {
    param([string]$Clone, [string]$Tip)
    $f = Invoke-HubGit -Arguments @('fetch', '--no-tags', '--quiet', $Clone, 'refs/remotes/origin/main') -AllowFail -Quiet
    if ($f.Code -ne 0) { throw "fetch from the loop clone into $($script:HubUiLive) failed: $(@($f.Output) -join ' ')" }
    $fh = "$((Invoke-HubGit -Arguments @('rev-parse', 'FETCH_HEAD') -Quiet).Output | Select-Object -Last 1)".Trim()
    if ($fh -ne $Tip) { throw "the loop clone's origin/main is $fh, expected $Tip" }
    $m = Invoke-HubGit -Arguments @('merge', '--ff-only', '--quiet', $Tip) -AllowFail -Quiet
    if ($m.Code -ne 0) { throw "fast-forward of $($script:HubUiLive) to $Tip failed: $(@($m.Output) -join ' ')" }
    if ((Get-HubHead) -ne $Tip) { throw "$($script:HubUiLive) HEAD is not $Tip after the fast-forward" }
    Write-Log "$($script:HubUiLive) fast-forwarded to $Tip"
}

# A clean worktree of the hub clone at $Sha with the dashboard's dependencies, under WORK.
function Get-HubWorktree {
    param([string]$Sha, [string]$Name = 'hubui-deploy')
    $clone = Get-ClonePath $script:HubUiRepo
    $wt = Join-Path $script:LoopHome "work\$Name"
    if (Test-Path -LiteralPath $wt) {
        $null = Invoke-Git -Repo $clone -Arguments @('worktree', 'remove', '--force', $wt) -AllowFail -Quiet
        if (Test-Path -LiteralPath $wt) { Remove-Item -LiteralPath $wt -Recurse -Force }
    }
    $null = Invoke-Git -Repo $clone -Arguments @('worktree', 'prune') -AllowFail -Quiet
    Invoke-Git -Repo $clone -Arguments @('worktree', 'add', '--detach', $wt, $Sha) -Quiet | Out-Null
    $r = Invoke-Native -File $script:NpmCmd -Arguments @('ci', '--no-audit', '--no-fund') -WorkDir (Join-Path $wt $script:HubUiDash) -AllowFail -Quiet
    if ($r.Code -ne 0) { throw "npm ci failed in the hub worktree (exit $($r.Code))" }
    return $wt
}

# Build dist in $Wt and, when it differs from the commit, commit + push it to main. Returns the new tip (or the
# worktree's HEAD when nothing changed). Throws on failure, BEFORE pushing anything that did not pass the checks.
function Publish-HubDist {
    param([string]$Wt, [string]$Message, [string]$ExpectString = '', [string]$AbsentString = '')
    $env:TEMP = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()); $env:TMP = $env:TEMP
    $dash = Join-Path $Wt $script:HubUiDash
    $r = Invoke-Native -File $script:NpmCmd -Arguments @('run', 'build') -WorkDir $dash -AllowFail -Quiet
    if ($r.Code -ne 0) { throw ("dashboard build failed (exit $($r.Code)): " + (($r.Output | Select-Object -Last 6) -join ' | ')) }
    $dist = Join-Path $dash 'dist'
    $d = Test-HubDist -Dist $dist; if ($d) { throw $d }
    $l = Test-HubUiLoad -DashWithModules $dash -Dist $dist -ExpectString $ExpectString -AbsentString $AbsentString; if ($l) { throw $l }
    $st = @((Invoke-Git -Repo $Wt -Arguments @('status', '--porcelain', '--untracked-files=all') -Quiet).Output | Where-Object { "$_".Trim() })
    $paths = @($st | ForEach-Object { "$_".Substring(3).Trim('"') -replace '^.* -> ', '' })
    $bad = @($paths | Where-Object { $p = $_; -not @($script:HubUiOutputs | Where-Object { $p -eq $_ -or $p.StartsWith("$_/") }).Count })
    if ($bad.Count) { throw "the build changed files outside $($script:HubUiOutputs -join ', '): $($bad -join ', ')" }
    $head = Get-GitValue -Repo $Wt -Arguments @('rev-parse', 'HEAD')
    if ($paths.Count -eq 0) { Write-Log 'the build matches the committed dist: nothing to commit'; return $head }
    Invoke-Git -Repo $Wt -Arguments (@('add', '-A', '--') + $script:HubUiOutputs) -Quiet | Out-Null
    $mf = Join-Path $script:LoopHome 'work\hubui-dist-msg.txt'
    [IO.File]::WriteAllText($mf, "$Message`n`n$($script:CommitTrailer)`n", (New-Object Text.UTF8Encoding $false))
    Invoke-Git -Repo $Wt -Arguments @('commit', '-q', '-F', $mf) | Out-Null
    $p = Invoke-Git -Repo $Wt -Arguments @('push', 'origin', 'HEAD:main') -AllowFail
    if ($p.Code -ne 0) { throw "push of the rebuilt dist to main failed (main moved?): $(@($p.Output) -join ' ')" }
    $tip = Get-GitValue -Repo $Wt -Arguments @('rev-parse', 'HEAD')
    Invoke-Git -Repo (Get-ClonePath $script:HubUiRepo) -Arguments @('fetch', 'origin', '--prune') -Quiet | Out-Null
    Write-Log "rebuilt dist committed and pushed to main as $tip ($($paths.Count) file(s))"
    return $tip
}

# deploy.ps1 step 3 for the hub-ui repo. Returns @{ Ok; Why; Tip; DistSha; Wt }.
function Invoke-HubUiDeploy {
    param([string]$MergeSha, [int]$Issue, [string]$ExpectString = '')
    $res = @{ Ok = $false; Why = ''; Tip = ''; DistSha = ''; Wt = '' }
    $clone = Get-ClonePath $script:HubUiRepo
    try {
        Invoke-Git -Repo $clone -Arguments @('fetch', 'origin', '--prune') -Quiet | Out-Null
        $why = Test-HubUiDeployable -Clone $clone
        if ($why) { $res.Why = $why; return $res }
        $base = Get-GitValue -Repo $clone -Arguments @('rev-parse', 'origin/main')
        if ((Invoke-Git -Repo $clone -Arguments @('merge-base', '--is-ancestor', $MergeSha, $base) -AllowFail -Quiet).Code -ne 0) { $res.Why = "$MergeSha is not on origin/main"; return $res }
        $before = Get-HubHead
        $wt = Get-HubWorktree -Sha $base
        $res.Wt = $wt
        $tip = Publish-HubDist -Wt $wt -ExpectString $ExpectString -Message "dashboard: rebuild dist (Commons loop, vekbui96/ops-hub#$Issue)`n`nBuilt from $base, which contains the merge $MergeSha."
        if ($tip -ne $base) { $res.DistSha = $tip }
        Save-State "hubui-$Issue" @{ issue = $Issue; mergeSha = $MergeSha; base = $base; distSha = $res.DistSha; tip = $tip; hubBefore = $before; utc = [DateTime]::UtcNow.ToString('o') }
        Sync-HubLive -Clone $clone -Tip $tip
        $res.Tip = $tip; $res.Ok = $true
    } catch { $res.Why = "$_" }
    return $res
}

# deploy.ps1 verification. $null or the reason.
function Test-HubUiLive {
    param([string]$Tip, [string]$Wt, [string]$ExpectString = '')
    $head = Get-HubHead
    if ($head -ne $Tip) { return "$($script:HubUiLive) is at $head, not $Tip" }
    $live = Join-Path $script:HubUiLive "$($script:HubUiDash)\dist"
    $built = Join-Path $Wt "$($script:HubUiDash)\dist"
    $hash = { param($d) @(Get-ChildItem -LiteralPath $d -Recurse -File | ForEach-Object { $_.FullName.Substring($d.Length).ToLowerInvariant() + '=' + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash } | Sort-Object) -join ';' }
    if ((& $hash $live) -ne (& $hash $built)) { return "the live dist ($live) differs from the build that was checked" }
    $d = Test-HubDist -Dist $live; if ($d) { return "live dist: $d" }
    $l = Test-HubUiLoad -DashWithModules (Join-Path $Wt $script:HubUiDash) -Dist $live -ExpectString $ExpectString
    if ($l) { return "live dist: $l" }
    Write-Log "hub dashboard live check passed ($live at $($Tip.Substring(0,7)))"
    return $null
}

# Rollback for the hub-ui repo (called through Invoke-RevertOnMain). Returns the new tip; throws when the change may
# still be live.
function Invoke-HubUiRevert {
    param([string]$Repo, [string]$Sha)
    $full = Get-GitValue -Repo $Repo -Arguments @('rev-parse', $Sha)
    # the change-specific string: deploy.ps1 sets HubUiAbsent; rollback.ps1 has -AbsentString (StrictMode-safe reads)
    $absent = @('HubUiAbsent', 'AbsentString', 'ExpectString') | ForEach-Object { "$(Get-Variable -Scope Script -Name $_ -ValueOnly -ErrorAction SilentlyContinue)" } | Where-Object { $_ } | Select-Object -First 1
    $wasLive = $false
    $head = Get-HubHead
    if ($head) { $wasLive = ((Invoke-HubGit -Arguments @('merge-base', '--is-ancestor', $full, $head) -AllowFail -Quiet).Code -eq 0) }
    $rec = $null
    foreach ($f in @(Get-ChildItem -LiteralPath (Join-Path $script:LoopHome 'state') -Filter 'hubui-*.json' -File -ErrorAction SilentlyContinue)) {
        try { $x = [IO.File]::ReadAllText($f.FullName) | ConvertFrom-Json; if ("$($x.mergeSha)" -eq $full) { $rec = $x } } catch { }
    }
    if ($rec -and "$($rec.distSha)" -match '^[0-9a-f]{40}$') { $null = & $script:KitRevertOnMain -Repo $Repo -Sha "$($rec.distSha)" }
    $tip = & $script:KitRevertOnMain -Repo $Repo -Sha $full
    # rebuild at the new tip: reverting the dist commit restores the previous build; commit only if it differs
    try {
        $wt = Get-HubWorktree -Sha $tip -Name 'hubui-rollback'
        $tip = Publish-HubDist -Wt $wt -AbsentString "$absent" -Message "dashboard: rebuild dist after the Commons loop rolled back $($full.Substring(0,7))"
    } catch {
        Write-Log "rebuild after the rollback failed: $_" 'ERROR'
        if ($wasLive) { throw "rollback rebuild failed while the change is live: $_" }
    }
    $why = Test-HubUiDeployable -Clone $Repo
    if ($why) {
        if ($wasLive) { throw "cannot fast-forward $($script:HubUiLive) to the rollback ($why); the change is still live there" }
        Write-Log "the change never reached $($script:HubUiLive); not fast-forwarding it now: $why" 'WARN'
        return $tip
    }
    Sync-HubLive -Clone $Repo -Tip $tip
    $live = Join-Path $script:HubUiLive "$($script:HubUiDash)\dist"
    $d = Test-HubDist -Dist $live; if ($d) { throw "after the rollback: $d" }
    $l = Test-HubUiLoad -DashWithModules (Join-Path (Join-Path $script:LoopHome 'work\hubui-rollback') $script:HubUiDash) -Dist $live -AbsentString "$absent"
    if ($l) { throw "after the rollback: $l" }
    Write-Log "hub dashboard rolled back: $($script:HubUiLive) at $tip, verified"
    return $tip
}

# The kit's Invoke-RevertOnMain (lib.ps1) for every other repo; the hub-ui clone gets the dist-aware rollback.
# hooks.ps1 is dot-sourced after lib.ps1 in every script, so this later definition is the one that runs.
if (-not (Get-Variable -Scope Script -Name KitRevertOnMain -ValueOnly -ErrorAction SilentlyContinue)) { $script:KitRevertOnMain = ${function:Invoke-RevertOnMain} }
function Invoke-RevertOnMain {
    param([string]$Repo, [string]$Sha)
    $isHub = $false
    if ($script:HubUiRepo) {
        $hc = [IO.Path]::GetFullPath((Get-ClonePath $script:HubUiRepo)).TrimEnd('\')
        $isHub = ([IO.Path]::GetFullPath($Repo).TrimEnd('\') -ieq $hc)
    }
    if ($isHub) { return (Invoke-HubUiRevert -Repo $Repo -Sha $Sha) }
    return (& $script:KitRevertOnMain -Repo $Repo -Sha $Sha)
}
