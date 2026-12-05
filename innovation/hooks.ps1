# PROJECT HOOKS, NON-ELEVATED side. Dot-sourced after lib.ps1 by test-gate.ps1, merge-pr.ps1, deploy.ps1
# and rollback.ps1. This is the file to edit per project (with loop.config.json and hooks-server.ps1).
# Every function below is called by the generic scripts; keep the names and return shapes.
#
. "$PSScriptRoot\feedback.ps1"   # PROJECT (commons): Test-NoteLeak for Test-MergeLine
. "$PSScriptRoot\hooks-hubui.ps1"   # PROJECT (commons): the hub-ui target (ops-hub dashboard/), its gate, deploy and rollback
$script:FbShinglesCache = $null
#
# Search for "HOOK:" to find each decision. The defaults implement a Node/Vite front end deployed by a
# GitHub Actions workflow on merge (frontend.mode = workflow). Replace what does not fit, from the recon
# report. Keep it PowerShell 5.1 and ASCII. Never read or print a secret here.

# ---- HOOK: test gate ---------------------------------------------------------------------------
# Steps the loop may run through test-gate.ps1. 'all' expands to $script:TestStepsAll. Each step gets the
# repo name (config repos[].name), the clone path, and the issue/expect-string/unit-filter arguments.
# Return $null on success or a one-line failure reason. Everything runs in the LOOP'S CLONE, never in
# D:\projects or a live dir. Tests must never touch live data or the live service (alternate ports,
# scratch data dirs, dead URLs for real-world side effects).
$script:TestStepsAll = @('install', 'verify', 'build')
$script:TestStepsValid = @('install', 'format', 'verify', 'unit', 'build', 'e2e')

function Invoke-TestStep {
    param([string]$Step, [string]$RepoName, [string]$RepoPath, [string]$Issue, [string]$ExpectString, [string]$UnitFilter)
    # PROJECT (commons): the ops hub dashboard has its own steps (hooks-hubui.ps1)
    if (Test-IsHubUiRepo $RepoName) { return (Invoke-HubUiTestStep -Step $Step -RepoPath $RepoPath -ExpectString $ExpectString -UnitFilter $UnitFilter) }
    $npm = $script:NpmCmd
    switch ($Step) {
        'install' {
            # lockfile install only: the loop cannot run `npm install` (a lockfile drift means the change
            # does not fit the loop). yarn projects: yarn.cmd install --frozen-lockfile.
            $r = Invoke-Native -File $npm -Arguments @('ci', '--no-audit', '--no-fund') -WorkDir $RepoPath -AllowFail -Quiet
            if ($r.Code -ne 0) { return "npm ci failed (exit $($r.Code)); package.json and the lockfile must agree" }
        }
        'format' {
            $r = Invoke-Native -File $npm -Arguments @('run', 'format') -WorkDir $RepoPath -AllowFail -Quiet
            if ($r.Code -ne 0) { return "npm run format failed (exit $($r.Code))" }
        }
        'verify' {
            # PROJECT (commons): both repos run `npm run verify` (format check, typecheck, lint, every test), the
            # same set CI runs. commons-api also checks its vendored node-kit pin like CI does. Recon 2026-12-04:
            # commons ~100 s, commons-api ~85 s. One commons test (OpsPanel theme) failed once locally and passes in
            # CI; a failing run is retried ONCE and both results are logged, never more (a real failure fails twice).
            # TEMP must be a long path: an 8.3 short TEMP (VEBUI~1) breaks the commons-api runner tests.
            $env:TEMP = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()); $env:TMP = $env:TEMP
            if ($RepoName -eq 'commons-api') {
                $k = Invoke-Native -File $script:NodeExe -Arguments @('scripts/sync-node-kit.mjs', '--check') -WorkDir $RepoPath -AllowFail -Quiet
                if ($k.Code -ne 0) { return 'vendored node-kit does not match its pin (vendor/ is protected; never edit it)' }
            }
            $r = $null
            foreach ($attempt in 1, 2) {
                $r = Invoke-Native -File $npm -Arguments @('run', 'verify') -WorkDir $RepoPath -AllowFail -Quiet
                $tail = @($r.Output | Where-Object { $_ -match 'Tests\s+\d|Test Files|FAIL|error|problems?\)' } | Select-Object -Last 10)
                foreach ($t in $tail) { Write-Log "  [$attempt] $t" }
                if ($r.Code -eq 0) { break }
                if ($attempt -eq 1) { Write-Log "verify failed once in $RepoName (exit $($r.Code)); retrying once to rule out a timing flake" 'WARN' }
            }
            if ($r.Code -ne 0) { return ("verify failed twice (exit $($r.Code)): " + (($tail | Select-Object -Last 4) -join ' | ')) }
        }
        'unit' {
            if (-not $UnitFilter -or $UnitFilter -notmatch '^[A-Za-z0-9_./\\-]+$') { return '-UnitFilter <path to a test file> is required (letters, digits, . / \ _ - only)' }
            $r = Invoke-Native -File $npm -Arguments @('exec', '--', 'vitest', 'run', $UnitFilter) -WorkDir $RepoPath -AllowFail -Quiet
            foreach ($t in @($r.Output | Select-Object -Last 25)) { Write-Log "  $t" }
            if ($r.Code -ne 0) { return "unit run $UnitFilter failed (exit $($r.Code))" }
        }
        'build' {
            # PROJECT (commons): commons-api builds plain JS into dist\ (node scripts/build.mjs, as CI does).
            # commons builds BOTH targets like CI: public (base /commons/, check-dist public: no private app reached
            # the Pages bundle) and private (base /, check-dist private). The -ExpectString must be in the PRIVATE
            # build (it holds every app); whether it is also public decides the Pages check at deploy time.
            if ($RepoName -eq 'commons-api') {
                $r = Invoke-Native -File $npm -Arguments @('run', 'build') -WorkDir $RepoPath -AllowFail -Quiet
                if ($r.Code -ne 0) { return ("build failed (exit $($r.Code)): " + (($r.Output | Select-Object -Last 6) -join ' | ')) }
                if (-not (Test-Path -LiteralPath (Join-Path $RepoPath 'dist\index.js'))) { return 'dist\index.js missing after the build' }
                return $null
            }
            $pub = Invoke-CommonsBuild -RepoPath $RepoPath -Target 'public' -ExpectString $ExpectString
            if ($pub.Error) { return $pub.Error }
            Write-Log "public build ok: entry $($pub.Entry); ExpectString in public bundle: $($pub.HasExpect)"
            $prv = Invoke-CommonsBuild -RepoPath $RepoPath -Target 'private' -ExpectString $ExpectString
            if ($prv.Error) { return $prv.Error }
            Write-Log "private build ok: entry $($prv.Entry)"
            if ($ExpectString -and -not $prv.HasExpect) { return 'ExpectString not found in any file of the private build' }
        }
        'e2e' {
            # HOOK: end-to-end tests on ALTERNATE ports with scratch data, never the live service. Refuse if a
            # port is busy (a reused server could be the live one). Run in the background (can exceed 10 min).
            return 'e2e is not configured for this project (hooks.ps1 Invoke-TestStep e2e)'
        }
        default { return "unknown step $Step" }
    }
    return $null
}

# ---- HOOK: what counts as front-end ----------------------------------------------------------------
# Changed files that ship in the public bundle. A merge touching any of them must be deployed with an
# -ExpectString (a string only the new build contains) so the live check can prove the new build is served.
function Test-IsFrontendFile {
    param([string]$Path)
    $p = $Path.Replace('\', '/')
    if ($p -match '\.test\.[jt]sx?$|/__tests__/|^e2e/|^test/') { return $false }
    foreach ($re in @(Get-Cfg 'frontend.paths' @('^src/', '^public/', '^index\.html$'))) { if ($p -match $re) { return $true } }
    return $false
}

# ---- HOOK: extra merge checks on added lines ----------------------------------------------------------
# merge-pr.ps1 calls this for every ADDED line of the PR diff. Return a refusal reason or $null.
function Test-MergeLine {
    param([string]$File, [string]$Line)
    foreach ($root in @(Get-Cfg 'liveRoots' @('D:\services'))) {
        if ($Line -match ('(?i)' + [regex]::Escape($root).Replace('\\', '[\\/]+'))) { return "$File adds a reference to $root (code and tests must never point at live data)" }
    }
    if ($Line -match 'VITE_[A-Z_]*(TOKEN|SECRET|KEY|PASSWORD)') { return "$File puts a secret-looking name in a VITE_ variable (ships in the public bundle)" }
    # PROJECT (commons): both repos are PUBLIC. An added line (code, comment, test, fixture) must never quote a
    # private Live feedback note (feedback.ps1; shingles of every batch copied under <LoopHome>\feedback).
    if ($null -eq $script:FbShinglesCache) { $script:FbShinglesCache = Get-NoteShingles }
    $leak = Test-NoteLeak -Text $Line -Shingles $script:FbShinglesCache
    if ($leak) { return "${File}: $leak (feedback stays on server-pc)" }
    if ($Line -match '\bfb[bi]_[0-9a-f]{16}\b') { return "${File}: names a feedback batch/item id (ids belong in the private plan issue, not the public repo)" }
    # a rule with "files" applies only to those repo-relative paths (e.g. ^dashboard/ = the ops hub dashboard)
    foreach ($rule in @(Get-Cfg 'mergeLineDeny' @())) {
        if ($rule.files -and ($File.Replace('\', '/') -notmatch $rule.files)) { continue }
        if ($Line -match $rule.pattern) {
            if (Test-NewAppLineException -File $File -Line $Line -Rule $rule) { continue }
            return "${File}: $($rule.why)"
        }
    }
    return $null
}

# PROJECT (commons), app proposals (feedback.ps1 "App proposals"): the two narrow exceptions to the merge-line rules,
# only for a step of a new-app plan. merge-pr.ps1 sets $script:MergeIssueLabels from check-approval.ps1 (the issue's
# labels; only the runner sets kind:* labels, sessions may touch loop:* state labels only). Without them: no exception.
#  - the schema rule: CREATE TABLE / CREATE INDEX of the NEW app's own tables (named <id>_..., or an index ON one), in
#    a file under src/apps/<id>/ (its commons-api router and migrations). ALTER and DROP are never excepted.
#  - the public-visibility rule: only the Make public step (kind:make-public), only in src/apps/<id>/manifest.ts.
# The rules are told apart by their patterns so loop.config.json (copied to the elevated side) stays unchanged.
$script:MergeIssueLabels = @()
function Get-NewAppMergeContext {
    $labels = @($script:MergeIssueLabels | Where-Object { $_ } | ForEach-Object { "$_" })
    if ($labels -notcontains 'kind:new-app') { return $null }
    $apps = @($labels | Where-Object { $_ -like 'app:*' } | ForEach-Object { $_.Substring(4) })
    if ($apps.Count -ne 1 -or $apps[0] -notmatch '^[a-z0-9]+(?:-[a-z0-9]+)*$') { return $null }
    return @{ App = $apps[0]; MakePublic = ($labels -contains 'kind:make-public') }
}
function Test-NewAppLineException {
    param([string]$File, [string]$Line, $Rule)
    $ctx = Get-NewAppMergeContext
    if (-not $ctx) { return $false }
    $f = $File.Replace('\', '/')
    $pat = "$($Rule.pattern)"
    if ($pat.Contains('(CREATE|ALTER|DROP)')) {
        if ($f -notmatch ('^src/apps/' + [regex]::Escape($ctx.App) + '/')) { return $false }
        if ($Line -match '(?i)\b(ALTER|DROP)\s+(TABLE|INDEX|COLUMN)\b') { return $false }
        $prefix = ($ctx.App -replace '-', '_') + '_'
        $all = [regex]::Matches($Line, '(?i)\bCREATE\s+(TABLE|INDEX|COLUMN)\b').Count
        $ms = [regex]::Matches($Line, '(?i)\bCREATE\s+(TABLE|INDEX)\s+(?:IF\s+NOT\s+EXISTS\s+)?["`\[]?([A-Za-z0-9_]+)["`\]]?(?:\s+ON\s+["`\[]?([A-Za-z0-9_]+))?')
        if ($ms.Count -eq 0 -or $ms.Count -ne $all) { return $false }
        foreach ($m in $ms) {
            $name = $m.Groups[2].Value.ToLowerInvariant(); $on = $m.Groups[3].Value.ToLowerInvariant()
            $ok = $name.StartsWith($prefix) -or ($m.Groups[1].Value -match '(?i)^index$' -and $on.StartsWith($prefix))
            if (-not $ok) { return $false }
        }
        return $true
    }
    if ($pat.Contains('visibility')) {
        return ($ctx.MakePublic -and $f -eq "src/apps/$($ctx.App)/manifest.ts")
    }
    return $false
}

# ---- HOOK: front-end deploy -------------------------------------------------------------------------
# Called by deploy.ps1 after merge-pr.ps1 merged $MergeSha into the front-end repo. Return $true when the
# deploy mechanism finished (the live check comes after, in Test-FrontendLive).
#   workflow: merging already started the deploy; wait for THIS sha's run.
#   manual:   the project deploys by hand (e.g. `yarn deploy` pushing gh-pages). Implement it here, keep
#             the previous artifact (e.g. record the gh-pages sha before pushing) for an instant rollback,
#             and see D:\projects\solid-website\innovation\deploy-frontend.ps1 for a worked example.
#   none:     nothing to deploy (library, server-only project).
#
# PROJECT (commons): mode=manual because the front end has TWO targets from one repo:
#   1. Pages (public build): merging main starts deploy-pages.yml; wait for THIS sha's run (as mode=workflow).
#   2. the private build in frontend.privateDir (D:\services\commons-web, served on the tailnet only). Today Ve's
#      agent runs `npm run deploy:private` as VeBui (not elevated); the loop does the same steps from its own
#      worktree at the merge sha: build COMMONS_TARGET=private, check-dist private, then mirror into the folder,
#      after copying the current folder to <LoopHome>\state\commons-web-prev (the instant rollback). It never
#      touches tailscale serve (commons-api's deploy owns the :8445 handlers).
# A merge with no front-end file (tests, docs) publishes nothing privately.
$script:CommonsPublicHasExpect = $false   # set by Invoke-FrontendDeploy for Test-FrontendLive (same process)
$script:CommonsPrivateEntry = ''

function Invoke-CommonsBuild {
    # Build one target into <RepoPath>\dist and check it like CI. Env is set in PowerShell (never Git Bash:
    # MSYS rewrites /commons/ and the page is blank) and restored after. Returns @{ Error; Entry; HasExpect; Dist }.
    param([string]$RepoPath, [ValidateSet('public', 'private')][string]$Target, [string]$ExpectString = '')
    $saved = @{ T = $env:COMMONS_TARGET; B = $env:VITE_BASE }
    $res = @{ Error = $null; Entry = ''; HasExpect = $false; Dist = (Join-Path $RepoPath 'dist') }
    try {
        $env:COMMONS_TARGET = $Target
        if ($Target -eq 'public') { $env:VITE_BASE = '/commons/' } else { Remove-Item Env:VITE_BASE -ErrorAction SilentlyContinue }
        $r = Invoke-Native -File $script:NpmCmd -Arguments @('run', 'build') -WorkDir $RepoPath -AllowFail -Quiet
        if ($r.Code -ne 0) { $res.Error = "$Target build failed (exit $($r.Code)): " + (($r.Output | Select-Object -Last 6) -join ' | '); return $res }
        $c = Invoke-Native -File $script:NodeExe -Arguments @('scripts/check-dist.mjs', $Target) -WorkDir $RepoPath -AllowFail -Quiet
        if ($c.Code -ne 0) { $res.Error = "check-dist $Target failed: " + (($c.Output | Select-Object -Last 4) -join ' | '); return $res }
        $idx = Join-Path $res.Dist 'index.html'
        if (-not (Test-Path -LiteralPath $idx)) { $res.Error = "$Target build has no index.html"; return $res }
        $base = $(if ($Target -eq 'public') { "$(Get-Cfg 'frontend.assetBase')" } else { "$(Get-Cfg 'frontend.privateAssetBase' '/assets/')" })
        $m = [regex]::Match((Get-Content -LiteralPath $idx -Raw), "src=`"($([regex]::Escape($base))[A-Za-z0-9_\-\.]+\.js)`"")
        if (-not $m.Success) { $res.Error = "$Target index.html does not load an entry under $base (wrong base path?)"; return $res }
        $res.Entry = $m.Groups[1].Value
        if ($ExpectString) {
            $hit = Get-ChildItem -LiteralPath $res.Dist -Recurse -File -Include *.js, *.css, *.html | Select-String -SimpleMatch -Pattern $ExpectString -List | Select-Object -First 1
            $res.HasExpect = [bool]$hit
        }
        return $res
    } finally {
        if ($null -eq $saved.T) { Remove-Item Env:COMMONS_TARGET -ErrorAction SilentlyContinue } else { $env:COMMONS_TARGET = $saved.T }
        if ($null -eq $saved.B) { Remove-Item Env:VITE_BASE -ErrorAction SilentlyContinue } else { $env:VITE_BASE = $saved.B }
    }
}

function Get-CommonsWorktree {
    # A clean worktree of the front-end clone at $Sha (never the session's working tree), with dependencies.
    param([string]$RepoName, [string]$Sha)
    $clone = Get-ClonePath $RepoName
    $wt = Join-Path $script:LoopHome "work\commons-deploy"
    if (Test-Path -LiteralPath $wt) {
        $null = Invoke-Git -Repo $clone -Arguments @('worktree', 'remove', '--force', $wt) -AllowFail -Quiet
        if (Test-Path -LiteralPath $wt) { Remove-Item -LiteralPath $wt -Recurse -Force }
        $null = Invoke-Git -Repo $clone -Arguments @('worktree', 'prune') -AllowFail -Quiet
    }
    Invoke-Git -Repo $clone -Arguments @('worktree', 'add', '--detach', $wt, $Sha) -Quiet | Out-Null
    $r = Invoke-Native -File $script:NpmCmd -Arguments @('ci', '--no-audit', '--no-fund') -WorkDir $wt -AllowFail -Quiet
    if ($r.Code -ne 0) { throw "npm ci failed in the deploy worktree (exit $($r.Code))" }
    return $wt
}

function Publish-PrivateDir {
    # Mirror $Dist into frontend.privateDir. robocopy 0-7 = success, 8+ = failure.
    param([string]$Dist)
    $target = "$(Get-Cfg 'frontend.privateDir')"
    if ((Split-Path -Leaf $target) -ne 'commons-web') { throw "refusing to publish into '$target' (must be the commons-web folder)" }
    $r = Invoke-Native -File 'robocopy.exe' -Arguments @($Dist, $target, '/MIR', '/NJH', '/NJS', '/NP', '/NFL', '/NDL', '/R:2', '/W:2') -AllowFail -Quiet
    if ($r.Code -ge 8) { throw "robocopy into $target failed ($($r.Code))" }
}

function Save-PrivateBackup {
    # Copy of the folder as it is now, for the instant rollback; one generation, replaced on each deploy.
    param([string]$MergeSha)
    $target = "$(Get-Cfg 'frontend.privateDir')"
    $bak = Join-Path $script:LoopHome 'state\commons-web-prev'
    if (Test-Path -LiteralPath $bak) { Remove-Item -LiteralPath $bak -Recurse -Force }
    $r = Invoke-Native -File 'robocopy.exe' -Arguments @($target, $bak, '/MIR', '/NJH', '/NJS', '/NP', '/NFL', '/NDL') -AllowFail -Quiet
    if ($r.Code -ge 8) { throw "backup of $target failed ($($r.Code))" }
    Save-State 'commons-web-prev' @{ forMerge = $MergeSha; savedUtc = [DateTime]::UtcNow.ToString('o'); files = @(Get-ChildItem -LiteralPath $bak -Recurse -File).Count }
}

function Invoke-FrontendDeploy {
    param([string]$RepoName, [string]$MergeSha, [int]$Issue)
    $slug = (Get-RepoCfg $RepoName).slug
    if (-not (Wait-WorkflowRun -Slug $slug -Workflow (Get-Cfg 'frontend.workflow') -Sha $MergeSha)) { Write-Log "Pages run for $MergeSha did not succeed" 'ERROR'; return $false }
    $clone = Get-ClonePath $RepoName
    $parent = Get-GitValue -Repo $clone -Arguments @('rev-parse', "$MergeSha^1")
    $front = @(Get-ChangedFiles -Repo $clone -From $parent -To $MergeSha | Where-Object { Test-IsFrontendFile $_ })
    $expect = "$script:ExpectString"   # deploy.ps1's -ExpectString (hooks.ps1 is dot-sourced into its script scope)
    if ($front.Count -eq 0) { Write-Log 'no front-end file in this merge: private build not republished'; return $true }
    try {
        $wt = Get-CommonsWorktree -RepoName $RepoName -Sha $MergeSha
        $pub = Invoke-CommonsBuild -RepoPath $wt -Target 'public' -ExpectString $expect
        if ($pub.Error) { throw $pub.Error }
        $script:CommonsPublicHasExpect = $pub.HasExpect
        $prv = Invoke-CommonsBuild -RepoPath $wt -Target 'private' -ExpectString $expect
        if ($prv.Error) { throw $prv.Error }
        if ($expect -and -not $prv.HasExpect) { throw 'ExpectString is not in the private build of the merge' }
        Save-PrivateBackup -MergeSha $MergeSha
        Publish-PrivateDir -Dist $prv.Dist
        $script:CommonsPrivateEntry = $prv.Entry
        Save-State "commons-web-$Issue" @{ mergeSha = $MergeSha; entry = $prv.Entry; publicHasExpect = $pub.HasExpect; publishedUtc = [DateTime]::UtcNow.ToString('o') }
        Write-Log "private build published: entry $($prv.Entry); the change is $(if ($pub.HasExpect) { 'also' } else { 'not' }) in the public bundle"
        return $true
    } catch { Write-Log "private publish failed: $_" 'ERROR'; return $false }
}

# Content check of the private folder (no network: the tailnet site needs Ve's identity). index.html must load
# $Entry under privateAssetBase, every asset it names must exist and be non-empty, and $ExpectString must be in a
# built file ($AbsentString in none).
function Test-PrivateDir {
    param([string]$Entry = '', [string]$ExpectString = '', [string]$AbsentString = '')
    $dir = "$(Get-Cfg 'frontend.privateDir')"
    $base = "$(Get-Cfg 'frontend.privateAssetBase' '/assets/')"
    $idx = Join-Path $dir 'index.html'
    if (-not (Test-Path -LiteralPath $idx)) { return 'private index.html missing' }
    $html = Get-Content -LiteralPath $idx -Raw
    if ($Entry -and -not $html.Contains("src=`"$Entry`"")) { return "private index.html does not load $Entry" }
    foreach ($m in [regex]::Matches($html, "`"($([regex]::Escape($base))[A-Za-z0-9_\-\.]+\.(?:js|css))`"")) {
        $f = Join-Path $dir ($m.Groups[1].Value.TrimStart('/') -replace '/', '\')
        if (-not (Test-Path -LiteralPath $f) -or (Get-Item -LiteralPath $f).Length -lt 100) { return "private asset missing or empty: $($m.Groups[1].Value)" }
    }
    $files = @(Get-ChildItem -LiteralPath $dir -Recurse -File -Include *.js, *.css, *.html)
    if ($ExpectString -and -not ($files | Select-String -SimpleMatch -Pattern $ExpectString -List | Select-Object -First 1)) { return 'ExpectString not in the private folder' }
    if ($AbsentString -and ($files | Select-String -SimpleMatch -Pattern $AbsentString -List | Select-Object -First 1)) { return 'AbsentString still in the private folder' }
    return $null
}

# ---- HOOK: front-end live verification ----------------------------------------------------------------
# Verify by CONTENT, not status code: a blank SPA returns 200. Default: cache-busted index.html must name an
# entry asset under frontend.assetBase; with -NotSignature the asset set must differ from the previous
# build; every file reachable from index.html (its assets, then every chunk any fetched JS names, at ANY
# depth: live-check.ps1 Find-InChunkGraph) must load; -ExpectString must be in one of them (screens are
# code-split and nested: the entry alone, or one level of chunks, is a false negative) and -AbsentString in
# none; then a headless render (smoke.mjs) must show a non-empty root with no uncaught error.
# Asset names may be absolute ("/app/assets/x.js") or relative ("./assets/x.js"): both resolve against siteUrl.
function Get-EntryAsset {
    param([string]$Html)
    $base = [regex]::Escape("$(Get-Cfg 'frontend.assetBase' '/assets/')")
    $m = [regex]::Match($Html, "src=`"($base[A-Za-z0-9_\-\.]+\.js)`"")
    if ($m.Success) { return $m.Groups[1].Value }
    return $null
}
function Get-AssetSet {
    param([string]$Html)
    $base = [regex]::Escape("$(Get-Cfg 'frontend.assetBase' '/assets/')")
    return @([regex]::Matches($Html, "`"($base[A-Za-z0-9_\-\.]+\.(?:js|css))`"") | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
}
function Resolve-SiteUrl {
    param([string]$Site, [string]$Ref)
    return ([uri]::new([uri]$Site, $Ref)).AbsoluteUri
}
function Get-FrontendSignature {
    $url = "$(Get-Cfg 'frontend.siteUrl' '')"
    if (-not $url) { return '' }
    return ((Get-AssetSet (Invoke-Http -Url (Get-CacheBustedUrl $url)).Body) -join ',')
}
function Test-PagesLive {
    param([string]$ExpectString = '', [string]$AbsentString = '', [string]$NotSignature = '', [string]$RepoForSmoke = '', [string]$ShotPath = '', [int]$TimeoutSec = 600)
    $site = "$(Get-Cfg 'frontend.siteUrl' '')"
    if (-not $site) { Write-Log 'no frontend.siteUrl: nothing to verify'; return @{ Ok = $true; Asset = $null; Signature = $null } }
    $assetBase = "$(Get-Cfg 'frontend.assetBase' '/assets/')"
    $assetDir = Resolve-SiteUrl $site $assetBase
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    $last = ''
    while ((Get-Date) -lt $deadline) {
        $page = Invoke-Http -Url (Get-CacheBustedUrl $site)
        $asset = Get-EntryAsset $page.Body
        $sig = (Get-AssetSet $page.Body) -join ','
        if ($page.Status -ne 200 -or -not $asset) { $last = "page status=$($page.Status) entry=$asset" }
        elseif ($NotSignature -and $sig -eq $NotSignature) { $last = "still serving the previous build ($asset)" }
        else {
            $entry = Invoke-Http -Url (Resolve-SiteUrl $site $asset)
            if ($entry.Status -ne 200 -or $entry.Body.Length -lt 500) { $last = "entry $asset status=$($entry.Status)" }
            else {
                $roots = @(Get-AssetSet $page.Body | ForEach-Object { $_.Substring($assetBase.Length) })
                $entryName = $asset.Substring($assetBase.Length)
                $fetch = { param([string]$Name) Invoke-Http -Url ($assetDir + $Name) }
                $g = Find-InChunkGraph -Roots $roots -Fetch $fetch -Preloaded @{ $entryName = $entry } -ExpectString $ExpectString -AbsentString $AbsentString
                $bad = @($g.Unreachable).Count
                Write-Log ("live entry={0} files={1} maxDepth={2} unreachable={3}{4} expect={5}{6} absentHit={7}{8}" -f $asset, @($g.Files).Count, $g.MaxDepth, $bad,
                    $(if ($bad) { ' (' + ((@($g.Unreachable) | Select-Object -First 5) -join ', ') + ')' } else { '' }),
                    $g.Found, $(if ($g.FoundIn) { " ($($g.FoundIn), depth $($g.FoundDepth))" } else { '' }), $g.AbsentHit,
                    $(if ($g.Capped) { " CAPPED at $($script:LiveChunkCap) files" } else { '' }))
                $extra = Test-FrontendExtraLive
                if (((-not $ExpectString) -or $g.Found) -and (-not $g.AbsentHit) -and $bad -eq 0 -and -not $g.Capped -and -not $extra) {
                    if (-not $RepoForSmoke) { return @{ Ok = $true; Asset = $asset; Signature = $sig } }
                    $smokeArgs = @((Join-Path $script:KitDir 'smoke.mjs'), $RepoForSmoke, (Get-CacheBustedUrl $site), $(if ($ShotPath) { $ShotPath } else { '-' }), "$(Get-Cfg 'frontend.rootSelector' 'body')")
                    $s = Invoke-Native -File $script:NodeExe -Arguments $smokeArgs -AllowFail
                    if ($s.Code -eq 0) { return @{ Ok = $true; Asset = $asset; Signature = $sig } }
                    if ($s.Code -eq 2) { Write-Log 'render check could not run (no playwright-core or browser); served-bytes checks passed' 'WARN'; return @{ Ok = $true; Asset = $asset; Signature = $sig } }
                    $last = 'render check failed: ' + ($s.Output -join ' ')
                } elseif ($g.Capped) { $last = "chunk graph exceeds $($script:LiveChunkCap) files (raise `$script:LiveChunkCap in live-check.ps1 deliberately)" }
                elseif ($extra) { $last = $extra }
                else { $last = 'string/file checks not passing' }
            }
        }
        Write-Log "live check not yet passing: $last"
        Start-Sleep -Seconds 20
    }
    Write-Log "live site verification failed: $last" 'ERROR'
    return @{ Ok = $false; Asset = $null; Signature = $null }
}
# HOOK: other live URLs that must keep working after a front-end deploy (a sub-site, a download). Return
# $null when all pass, else a one-line reason. GET only.
function Test-FrontendExtraLive {
    return $null
}

# PROJECT (commons): both targets. The private folder must hold the new build ($ExpectString required there);
# Pages must keep serving a whole, rendering public build, and must carry $ExpectString (and a changed asset
# set) only when the public bundle of the merge does (a change to a private app never reaches Pages).
function Test-FrontendLive {
    param([string]$ExpectString = '', [string]$AbsentString = '', [string]$NotSignature = '', [string]$RepoForSmoke = '', [string]$ShotPath = '', [int]$TimeoutSec = 600)
    $p = Test-PrivateDir -Entry $script:CommonsPrivateEntry -ExpectString $ExpectString -AbsentString $AbsentString
    if ($p) { Write-Log "private build check failed: $p" 'ERROR'; return @{ Ok = $false; Asset = $null; Signature = $null } }
    Write-Log "private build check passed (entry $($script:CommonsPrivateEntry))"
    $pubExpect = ''; $pubNotSig = ''
    if ($script:CommonsPublicHasExpect) { $pubExpect = $ExpectString; $pubNotSig = $NotSignature }
    return (Test-PagesLive -ExpectString $pubExpect -AbsentString $AbsentString -NotSignature $pubNotSig -RepoForSmoke $RepoForSmoke -ShotPath $ShotPath -TimeoutSec $TimeoutSec)
}

# ---- HOOK: front-end rollback -------------------------------------------------------------------------
# Default (workflow mode): git revert the merge on main (never force-push main), wait for the revert's
# deploy run, verify the change-specific string is gone and the page renders. If main auto-deploys
# somewhere (Pages, Render), the revert is what keeps it in sync. Manual mode: restore the previous
# artifact first (instant), then revert main so the next manual deploy does not bring the change back.
function Invoke-FrontendRollback {
    param([string]$RepoName, [string]$MergeSha, [string]$AbsentString = '', [string]$ShotPath = '')
    # PROJECT (commons): 1. put the private folder back from <LoopHome>\state\commons-web-prev (instant, only when
    # this merge published it), 2. revert the merge on main, 3. wait for the revert's Pages run, 4. verify both:
    # the private folder no longer has $AbsentString, Pages renders without it.
    $clone = Get-ClonePath $RepoName
    $ok = $true
    $rec = Read-State 'commons-web-prev'
    $bak = Join-Path $script:LoopHome 'state\commons-web-prev'
    if ($rec -and "$($rec.forMerge)" -eq $MergeSha -and (Test-Path -LiteralPath $bak)) {
        try { Publish-PrivateDir -Dist $bak; Write-Log 'private folder restored from commons-web-prev' }
        catch { Write-Log "private folder restore failed: $_" 'ERROR'; $ok = $false }
    } else { Write-Log 'private folder was not published by this merge: nothing to restore there' }
    $tip = Invoke-RevertOnMain -Repo $clone -Sha $MergeSha
    if (-not (Wait-WorkflowRun -Slug (Get-RepoCfg $RepoName).slug -Workflow (Get-Cfg 'frontend.workflow') -Sha $tip)) { Write-Log "Pages run for the revert $tip did not succeed" 'ERROR'; return $false }
    $p = Test-PrivateDir -AbsentString $AbsentString
    if ($p) { Write-Log "after the restore: $p" 'ERROR'; $ok = $false }
    $v = Test-PagesLive -AbsentString $AbsentString -RepoForSmoke $clone -ShotPath $ShotPath -TimeoutSec 600
    return ($ok -and [bool]$v.Ok)
}
