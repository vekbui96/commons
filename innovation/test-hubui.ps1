<#
.SYNOPSIS
  Integration test of the hub-ui target (hooks-hubui.ps1) with NOTHING real touched: a bare copy of ops-hub as
  "origin", a fake live checkout in place of D:\hub, a scratch loop home, and a copy of innovation\ whose config
  points at them. It runs the real scripts: test-gate.ps1 (install, verify, build), deploy.ps1 on a loop merge
  (rebuild dist, commit + push, fast-forward the fake live checkout, verify), rollback.ps1 (revert dist + merge,
  rebuild, fast-forward, verify the string is gone), and deploy.ps1 refusing a dirty live checkout (rolled back,
  never live). Slow (npm ci + builds, ~3-5 min).
  powershell -ExecutionPolicy Bypass -File innovation\test-hubui.ps1 [-Source <ops-hub clone or URL>]
#>
param([string]$Source = 'git@github-ops-hub:vekbui96/ops-hub.git', [switch]$Keep)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$tmp = Join-Path ([IO.Path]::GetFullPath([IO.Path]::GetTempPath())) ('loop-hubui-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $tmp | Out-Null
$script:fail = 0; $script:pass = 0
function Check { param([bool]$Cond, [string]$What) if ($Cond) { $script:pass++; Write-Host "ok   $What" } else { $script:fail++; Write-Host "FAIL $What" } }
function Invoke-G { param([string]$Repo, [string[]]$A) $o = & git -C $Repo @A 2>&1 | ForEach-Object { "$_" }; if ($LASTEXITCODE -ne 0) { throw "git $($A -join ' ') failed: $($o -join ' ')" }; return $o }
function Invoke-Script { param([string]$Name, [string[]]$A)
    $o = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $innov $Name) @A 2>&1 | ForEach-Object { "$_" }
    return @{ Code = $LASTEXITCODE; Last = "$(@($o | Where-Object { "$_".Trim() }) | Select-Object -Last 1)"; All = $o } }
try {
    $origin = Join-Path $tmp 'origin.git'
    & git clone -q --bare $Source $origin 2>&1 | Out-Null; if ($LASTEXITCODE -ne 0) { throw "cannot clone $Source" }
    $live = Join-Path $tmp 'hublive'
    & git clone -q $origin $live 2>&1 | Out-Null
    $innov = Join-Path $tmp 'innovation'
    Copy-Item -LiteralPath $here -Destination $innov -Recurse
    $cfgPath = Join-Path $innov 'loop.config.json'
    $cfg = [IO.File]::ReadAllText($cfgPath) | ConvertFrom-Json
    $cfg.hubUi.liveCheckout = $live
    ($cfg.repos | Where-Object { $_.name -eq 'ops-hub' }).cloneUrl = $origin
    [IO.File]::WriteAllText($cfgPath, ($cfg | ConvertTo-Json -Depth 20), (New-Object Text.UTF8Encoding $false))
    $home2 = Join-Path $tmp 'home'
    foreach ($d in 'state', 'work', 'logs', 'clones', 'artifacts') { New-Item -ItemType Directory -Path (Join-Path $home2 $d) -Force | Out-Null }
    $env:INNOVATION_LOOP_COMMONS_HOME = $home2
    $clone = Join-Path $home2 'clones\ops-hub'
    & git clone -q $origin $clone 2>&1 | Out-Null
    foreach ($r in $clone, $live) { Invoke-G $r @('config', 'user.name', 'loop-test') | Out-Null; Invoke-G $r @('config', 'user.email', 'loop-test@example.invalid') | Out-Null }

    # ---- the gate in the clone: install, verify, build (with an ExpectString already in the bundle) ----
    $g = Invoke-Script 'test-gate.ps1' @('-Repo', 'ops-hub', '-Issue', '999', '-Step', 'all', '-ExpectString', 'Needs you')
    Check ($g.Code -eq 0 -and $g.Last -match '^TEST-GATE PASS') "test-gate all on the ops-hub clone ($($g.Last))"
    Check (@(Invoke-G $clone @('status', '--porcelain')).Count -eq 0) 'the gate leaves the clone clean (dist and tokens put back)'
    $g2 = Invoke-Script 'test-gate.ps1' @('-Repo', 'ops-hub', '-Issue', '999', '-Step', 'build', '-ExpectString', 'zz-not-in-the-bundle-qq')
    Check ($g2.Code -ne 0 -and $g2.Last -match 'headless load') "build with a string that is not in the bundle fails ($($g2.Last))"

    # ---- a loop merge on origin: a visible string change in dashboard/src ----
    $marker = 'nothing waiting zq7 hubui test'
    Invoke-G $clone @('checkout', '-q', '-b', 'loop/999-test', 'origin/main') | Out-Null
    $app = Join-Path $clone 'dashboard\src\components\App.tsx'
    $src = [IO.File]::ReadAllText($app)
    if (-not $src.Contains("'nothing waiting'")) { throw 'App.tsx no longer has the test anchor string' }
    [IO.File]::WriteAllText($app, $src.Replace("'nothing waiting'", "'$marker'"), (New-Object Text.UTF8Encoding $false))
    Invoke-G $clone @('commit', '-q', '-am', 'test change') | Out-Null
    Invoke-G $clone @('checkout', '-q', '-B', 'main', 'origin/main') | Out-Null
    Invoke-G $clone @('merge', '-q', '--no-ff', '-m', 'Merge loop/999-test', 'loop/999-test') | Out-Null
    Invoke-G $clone @('push', '-q', 'origin', 'HEAD:main') | Out-Null
    Invoke-G $clone @('fetch', '-q', 'origin') | Out-Null
    $m = "$(Invoke-G $clone @('rev-parse', 'HEAD'))".Trim()
    [IO.File]::WriteAllText((Join-Path $home2 'state\merge-999-ops-hub.json'), (@{ issue = 999; repo = 'ops-hub'; pr = 1; headSha = $m; mergeSha = $m; mergedUtc = [DateTime]::UtcNow.ToString('o') } | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
    $before = "$(Invoke-G $live @('rev-parse', 'HEAD'))".Trim()

    $d = Invoke-Script 'deploy.ps1' @('-Issue', '999', '-Repo', 'ops-hub', '-MergeSha', $m, '-ExpectString', $marker)
    Check ($d.Code -eq 0 -and $d.Last -match '^DEPLOY OK repo=ops-hub') "deploy: $($d.Last)"
    $tip = "$(Invoke-G $origin @('rev-parse', 'main'))".Trim()
    $liveHead = "$(Invoke-G $live @('rev-parse', 'HEAD'))".Trim()
    Check ($tip -ne $m -and $liveHead -eq $tip) "deploy: dist committed on top of the merge and the live checkout fast-forwarded ($($before.Substring(0,7)) -> $($tip.Substring(0,7)))"
    Check ("$(Invoke-G $origin @('log', '-1', '--format=%s', 'main'))" -match '^dashboard: rebuild dist \(Commons loop, vekbui96/ops-hub#999\)') 'deploy: the dist commit message'
    $outside = @(Invoke-G $origin @('diff', '--name-only', "$m..main") | Where-Object { $_ -notmatch '^dashboard/(dist|vendor/commons)/' })
    Check ($outside.Count -eq 0) "deploy: the dist commit changes only build outputs ($($outside -join ', '))"
    $hit = Get-ChildItem -LiteralPath (Join-Path $live 'dashboard\dist\assets') -Filter '*.js' | Select-String -SimpleMatch $marker -List
    Check ([bool]$hit) 'deploy: the live dist carries the new string'

    $rb = Invoke-Script 'rollback.ps1' @('-Issue', '999', '-Repo', 'ops-hub', '-MergeSha', $m, '-AbsentString', $marker)
    Check ($rb.Code -eq 0 -and $rb.Last -eq 'ROLLBACK OK') "rollback: $($rb.Last)"
    $tip2 = "$(Invoke-G $origin @('rev-parse', 'main'))".Trim()
    Check ("$(Invoke-G $live @('rev-parse', 'HEAD'))".Trim() -eq $tip2) 'rollback: the live checkout fast-forwarded to the reverts'
    $hit2 = Get-ChildItem -LiteralPath (Join-Path $live 'dashboard\dist\assets') -Filter '*.js' | Select-String -SimpleMatch $marker -List
    Check (-not $hit2) 'rollback: the string is gone from the live dist'
    $log = @(Invoke-G $origin @('log', '--format=%s', "$tip..main"))
    Check (@($log | Where-Object { $_ -match '^Revert ' }).Count -eq 2) "rollback: the dist commit and the merge were reverted ($($log -join ' / '))"
    Check ((@(Invoke-G $origin @('diff', '--name-only', "$before..main", '--', 'dashboard/dist'))).Count -eq 0) 'rollback: dist is byte-identical to before the deploy'

    # ---- a dirty live checkout: refused before anything is live, main reverted ----
    Invoke-G $clone @('fetch', '-q', 'origin') | Out-Null
    Invoke-G $clone @('checkout', '-q', '-B', 'loop/998-test', 'origin/main') | Out-Null
    $src = [IO.File]::ReadAllText($app)
    [IO.File]::WriteAllText($app, $src.Replace("'nothing waiting'", "'$marker'"), (New-Object Text.UTF8Encoding $false))
    Invoke-G $clone @('commit', '-q', '-am', 'test change 2') | Out-Null
    Invoke-G $clone @('checkout', '-q', '-B', 'main', 'origin/main') | Out-Null
    Invoke-G $clone @('merge', '-q', '--no-ff', '-m', 'Merge loop/998-test', 'loop/998-test') | Out-Null
    Invoke-G $clone @('push', '-q', 'origin', 'HEAD:main') | Out-Null
    $m2 = "$(Invoke-G $clone @('rev-parse', 'HEAD'))".Trim()
    [IO.File]::WriteAllText((Join-Path $home2 'state\merge-998-ops-hub.json'), (@{ issue = 998; repo = 'ops-hub'; pr = 2; headSha = $m2; mergeSha = $m2; mergedUtc = [DateTime]::UtcNow.ToString('o') } | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
    Add-Content -LiteralPath (Join-Path $live 'README.md') -Value 'local edit'
    $liveBefore = "$(Invoke-G $live @('rev-parse', 'HEAD'))".Trim()
    $d2 = Invoke-Script 'deploy.ps1' @('-Issue', '998', '-Repo', 'ops-hub', '-MergeSha', $m2, '-ExpectString', $marker)
    Check ($d2.Code -eq 2 -and $d2.Last -match '^DEPLOY ROLLED-BACK .*uncommitted changes') "deploy with a dirty live checkout: $($d2.Last)"
    Check ("$(Invoke-G $live @('rev-parse', 'HEAD'))".Trim() -eq $liveBefore) 'dirty live checkout: left untouched'
    Check ("$(Invoke-G $origin @('log', '-1', '--format=%s', 'main'))" -match '^Revert "Merge loop/998-test"') 'dirty live checkout: the merge was reverted on main'
} catch {
    $script:fail++; Write-Host "FAIL error: $_"
} finally {
    Remove-Item Env:INNOVATION_LOOP_COMMONS_HOME -ErrorAction SilentlyContinue
    if ($Keep) { Write-Host "kept $tmp" } else { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
if ($script:fail) { Write-Host "TEST-HUBUI FAIL ($($script:fail) of $($script:pass + $script:fail))"; exit 1 }
Write-Host "TEST-HUBUI PASS ($($script:pass) checks)"
exit 0
