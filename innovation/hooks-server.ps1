# PROJECT HOOKS, ELEVATED side. Dot-sourced after lib.ps1 by deploy-server.ps1 and rollback-server.ps1,
# which run ONLY from the admin-only copy in C:\ProgramData\innovation-loop-<project>\bin (install-task.ps1
# copies this file there). After editing it, re-run `install-task.ps1 -ElevatedOnly` from an elevated
# PowerShell; until then run-loop.ps1 sees the copy differs and refuses server deploys.
#
# The default strategy is "git checkout": server.liveDir is a git checkout of the server repo with a
# fetch-only HTTPS remote, and a deploy moves it forward with `git reset --hard <sha>` and restarts the
# service. For a build-an-artifact service (a jar, a dist folder), replace Invoke-ServerSwap /
# Invoke-ServerRestore: build in a staging dir outside the live dir, back up the live artifact (keep the
# previous one for instant rollback), stop service, swap, start. See the kit's references/deploy-patterns.md
# and D:\projects\solid-website\innovation\deploy-api.ps1.
#
# Search for "HOOK:". Never touch .env / NSSM settings / secrets here. Never write into data dirs.

# ---- PROJECT (commons): commons-api is an ARTIFACT service --------------------------------------------
# The NSSM service `commons-api` (LocalSystem) runs `node dist\index.js` from server.deployDir
# (D:\services\commons-api: dist\, dist.prev\, node_modules\, DEPLOYED.txt, data\commons.db). It is not a git
# checkout. server.liveDir is the elevated side's OWN clone of commons-api under C:\ProgramData (admin-only,
# fetched with the admin ssh_config: server.elevatedClone); it is the build source, and its HEAD is what the kit
# calls "live". A deploy runs the repo's own, tested deploy script from that clone at the target sha:
#   scripts\deploy.ps1 -SkipVerify   (CI already ran verify on the exact head; never run loop-written tests as
#                                     admin) -> build, stage dist.new, stop, dist -> dist.prev, swap, npm ci
#                                     --omit=dev --ignore-scripts when the lockfile changed, re-apply the service
#                                     settings, start, health, and its own auto-rollback to dist.prev.
#   scripts\deploy.ps1 -Rollback     (dist.prev back, restart, health).
# scripts\, vendor\, src\core\security.ts and the other deploy/auth files are protected paths, so the loop can never
# change what runs here as admin. Before the swap, scripts\backup-db.mjs takes a consistent VACUUM INTO copy of
# commons.db (never a byte copy of a live SQLite file), so server.dataDirs stays empty.

function Get-DeployedCommit {
    $f = Join-Path "$(Get-Cfg 'server.deployDir')" 'DEPLOYED.txt'
    if (-not (Test-Path -LiteralPath $f)) { return '' }
    $t = ((Get-Content -LiteralPath $f -Raw) -split '\s+')[0]
    if ($t -match '^[0-9a-f]{7,40}$') { return $t }
    return ''
}

# Return $null to proceed or a reason to refuse (nothing changed yet).
function Test-ServerPreconditions {
    param([string]$Prev, [string]$Target, [string[]]$Changed)
    $live = $script:LiveDir
    $dep = Get-DeployedCommit
    if (-not $dep) { return 'D:\services\commons-api\DEPLOYED.txt is missing or unreadable: deploy once by hand (npm run deploy) first' }
    $anc = Invoke-Git -Repo $live -Arguments @('merge-base', '--is-ancestor', $dep, $Target) -AllowFail -Quiet
    if ($anc.Code -ne 0) { return "the deployed build ($dep) is not an ancestor of $Target (a hand deploy from a branch?): needs Ve" }
    foreach ($f in 'scripts\deploy.ps1', 'scripts\backup-db.mjs', 'scripts\service-acl.ps1') {
        if (-not (Test-Path -LiteralPath (Join-Path $live $f))) { return "$f missing in the elevated clone" }
    }
    return $null
}

function Invoke-CommonsApiScript {
    param([string[]]$Arguments)
    $ps = "$PSHOME\powershell.exe"
    $r = Invoke-Native -File $ps -Arguments (@('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $script:LiveDir 'scripts\deploy.ps1')) + $Arguments) -WorkDir $script:LiveDir -AllowFail -Quiet
    foreach ($l in @($r.Output | Select-Object -Last 15)) { Write-Log "  deploy.ps1: $l" }
    return $r.Code
}

# Put $Target live. Throw on failure; deploy-server.ps1 then runs the restore.
function Invoke-ServerSwap {
    param([string]$Prev, [string]$Target, [string[]]$Changed, $Record, [string]$StateFile)
    $live = $script:LiveDir
    $Record.deployedBefore = Get-DeployedCommit
    $node = $script:NodeExe
    $bk = Invoke-Native -File $node -Arguments @('--no-warnings', (Join-Path $live 'scripts\backup-db.mjs'), '--db', "$(Get-Cfg 'server.dbFile')", '--dest', "$(Get-Cfg 'server.backupDir')", '--keep', "$(Get-Cfg 'server.keepSnapshots' 30)") -WorkDir $live -AllowFail -Quiet
    if ($bk.Code -ne 0) { throw "commons.db backup failed (exit $($bk.Code)): $(@($bk.Output) -join ' ')" }
    Write-Log "commons.db backup: $(@($bk.Output) | Select-Object -Last 1)"
    Invoke-Git -Repo $live -Arguments @('reset', '--hard', $Target) | Out-Null
    $Record.cloneMoved = $true; Save-JsonFile -Path $StateFile -Object $Record
    $file = "$(Get-Cfg 'server.install.file' $script:NpmCmd)"
    $r = Invoke-Native -File $file -Arguments @(Get-Cfg 'server.install.args' @('ci', '--no-audit', '--no-fund', '--ignore-scripts')) -WorkDir $live -AllowFail -Quiet
    if ($r.Code -ne 0) { $Record.installFailed = $true; throw "npm ci in the elevated clone failed (exit $($r.Code))" }
    $code = Invoke-CommonsApiScript -Arguments @('-SkipVerify')
    $Record.deployExit = $code
    if ($code -ne 0) { throw "scripts\deploy.ps1 failed (exit $code; it rolls itself back to dist.prev when health does not come up)" }
    $svc = "$(Get-Cfg 'server.serviceName')"
    if (-not (Wait-ServiceState -Name $svc -State 'Running' -TimeoutSec 90)) { throw 'service did not reach Running' }
}

# Put PREV back (from the record only, never from a request), restart. Throw on failure.
function Invoke-ServerRestore {
    param($Record)
    $live = $script:LiveDir
    $before = "$($Record.deployedBefore)"
    $now = Get-DeployedCommit
    if ($before -and $now -and $now -eq $before) {
        Write-Log "the deployed build is already $before (deploy.ps1 rolled itself back): making sure it runs"
        $svc = "$(Get-Cfg 'server.serviceName')"
        if ((Get-Service -Name $svc).Status -ne 'Running') { Start-Service -Name $svc }
    } else {
        $code = Invoke-CommonsApiScript -Arguments @('-Rollback')
        if ($code -ne 0) { throw "scripts\deploy.ps1 -Rollback failed (exit $code)" }
    }
    if ($Record.cloneMoved -and $Record.prevSha) { Invoke-Git -Repo $live -Arguments @('reset', '--hard', $Record.prevSha) | Out-Null }
    if (-not (Wait-ServiceState -Name "$(Get-Cfg 'server.serviceName')" -State 'Running' -TimeoutSec 90)) { throw 'service did not reach Running' }
}

# ---- HOOK: verification -----------------------------------------------------------------------------
# GET-only checks that never mutate data. Default:
#  - local health URL matches server.healthExpect, then N more checks with the service Running and the app
#    child pid stable (NSSM's auto-restart can hide a crash loop behind one good check)
#  - each server.smokeGets entry with retries; statuses listed in its upstreamStatuses are warnings after
#    every retry, not failures (a flaky upstream must not cause a false rollback)
#  - the public URL (Funnel etc.) health, retried
function Test-ServerHealthy {
    $svc = "$(Get-Cfg 'server.serviceName')"
    $health = "$(Get-Cfg 'server.healthUrl')"
    $expect = "$(Get-Cfg 'server.healthExpect' '.')"
    $stable = [int](Get-Cfg 'server.stableChecks' 6)
    $interval = [int](Get-Cfg 'server.checkIntervalSec' 10)
    $deadline = (Get-Date).AddSeconds([int](Get-Cfg 'server.startupTimeoutSec' 120))
    $up = $false
    while ((Get-Date) -lt $deadline) {
        $h = Invoke-Http -Url $health -TimeoutSec 10
        if ($h.Status -eq 200 -and $h.Body -match $expect) { $up = $true; break }
        Start-Sleep -Seconds 3
    }
    if (-not $up) { Write-Log "local health ($health) never matched" 'ERROR'; return $false }
    $pid0 = Get-ServiceChildPid
    Write-Log "health ok; app pid $pid0; watching for $($stable * $interval)s"
    for ($i = 1; $i -le $stable; $i++) {
        Start-Sleep -Seconds $interval
        $st = (Get-Service -Name $svc).Status
        $h = Invoke-Http -Url $health -TimeoutSec 10
        $p = Get-ServiceChildPid
        Write-Log "check $i/${stable}: service=$st health=$($h.Status) pid=$p"
        if ("$st" -ne 'Running') { Write-Log "service is $st" 'ERROR'; return $false }
        if (-not ($h.Status -eq 200 -and $h.Body -match $expect)) { Write-Log "health failed: $($h.Status)" 'ERROR'; return $false }
        if ($pid0 -and $p -and $p -ne $pid0) { Write-Log "app pid changed ${pid0} -> ${p}: the service manager restarted a crashing app" 'ERROR'; return $false }
    }
    foreach ($g in @(Get-Cfg 'server.smokeGets' @())) {
        $attempts = 5; if ($g.attempts) { $attempts = [int]$g.attempts }
        $r = Invoke-HttpRetry -Url $g.url -ExpectRegex "$($g.expect)" -Attempts $attempts
        if (-not $r.Ok) {
            if (@($g.upstreamStatuses) -contains $r.Status) { Write-Log "$($g.url) kept failing upstream ($($r.Status)); not treated as a deploy failure" 'WARN' }
            else { Write-Log "$($g.url) failed on every attempt ($($r.Status))" 'ERROR'; return $false }
        }
    }
    $pub = "$(Get-Cfg 'server.publicHealthUrl' '')"
    if ($pub) {
        $r = Invoke-HttpRetry -Url $pub -ExpectRegex $expect -Attempts 6 -DelaySec 5 -TimeoutSec 20
        if (-not $r.Ok) { Write-Log "public health ($pub) failed" 'ERROR'; return $false }
    }
    if ((Get-ServiceChildPid) -ne $pid0) { Write-Log 'app pid changed during the smoke checks' 'ERROR'; return $false }
    Write-Log 'server verification passed'
    return $true
}
