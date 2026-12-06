<#
.SYNOPSIS
  Unit tests for feedback.ps1 (PROJECT, commons): batch validation, pending detection, the session copy,
  status files, the plan files -> issue bodies, and the privacy checks. A fake spool in TEMP; no network, no gh.
  powershell -ExecutionPolicy Bypass -File innovation\test-feedback.ps1
#>
$ErrorActionPreference = 'Stop'
$cfg = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'loop.config.json')) | ConvertFrom-Json
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('loop-fb-test-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $tmp | Out-Null
[Environment]::SetEnvironmentVariable('INNOVATION_LOOP_' + ("$($cfg.project)".ToUpperInvariant() -replace '-', '_') + '_HOME', (Join-Path $tmp 'home'), 'Process')
. "$PSScriptRoot\lib.ps1"
. "$PSScriptRoot\feedback.ps1"
function Write-Log { param([string]$Message, [string]$Level = 'INFO') }
foreach ($d in 'home\state', 'home\work', 'spool\outbox', 'spool\status', 'spool\processed') { New-Item -ItemType Directory -Path (Join-Path $tmp $d) -Force | Out-Null }
$script:FbRoot = Join-Path $tmp 'spool'
$script:fail = 0; $script:pass = 0
function Check { param([bool]$Cond, [string]$What) if ($Cond) { $script:pass++ } else { $script:fail++; Write-Host "FAIL: $What" } }

$png = [byte[]](137, 80, 78, 71, 13, 10, 26, 10) + [byte[]](1..40)
function New-Batch {
    param([string]$Id, [string]$Submitted = '2026-12-04T20:00:00Z', [switch]$BadHash, [switch]$Extra)
    $dir = Join-Path $script:FbRoot "outbox\$Id"
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $f1 = Join-Path $dir 'fbi_00000000000000a1.png'; [IO.File]::WriteAllBytes($f1, $png)
    $h = (Get-FileHash -LiteralPath $f1 -Algorithm SHA256).Hash.ToLowerInvariant(); if ($BadHash) { $h = 'ab' * 32 }
    $b = [ordered]@{ schema = 1; kind = 'commons-feedback-batch'; batchId = $Id; createdAt = $Submitted; submittedAt = $Submitted; itemCount = 2
        items = @(
            [ordered]@{ id = 'fbi_00000000000000a1'; position = 1; note = 'the convert button on the units page is far too small to tap on my phone'; area = @{ app = 'units'; part = 'converter' }; route = '#/apps/units'; viewport = 'mobile'
                screenshot = [ordered]@{ file = 'fbi_00000000000000a1.png'; bytes = $png.Length; width = 390; height = 800; sha256 = $h }; createdAt = $Submitted; updatedAt = $Submitted },
            [ordered]@{ id = 'fbi_00000000000000a2'; position = 2; note = 'server map legend overlaps the chart in dark mode'; area = @{ app = 'server-map'; part = $null }; route = '#/apps/server-map'; viewport = 'desktop'
                screenshot = $null; createdAt = $Submitted; updatedAt = $Submitted }) }
    [IO.File]::WriteAllText((Join-Path $dir 'batch.json'), ($b | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
    if ($Extra) { [IO.File]::WriteAllText((Join-Path $dir 'run.ps1'), 'x') }
    return $dir
}

# ---- validation ----
$d1 = New-Batch -Id 'fbb_0000000000000001'
Check (Test-FeedbackBatch -Dir $d1).Ok 'a well-formed batch validates'
Check (-not (Test-FeedbackBatch -Dir (New-Batch -Id 'fbb_0000000000000002' -BadHash)).Ok) 'a screenshot whose sha256 differs is refused'
Check (-not (Test-FeedbackBatch -Dir (New-Batch -Id 'fbb_0000000000000003' -Extra)).Ok) 'an unexpected file in the batch folder is refused'
New-Item -ItemType Directory -Path (Join-Path $script:FbRoot 'outbox\.tmp-fbb_0000000000000009-x') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $script:FbRoot 'outbox\not-a-batch') -Force | Out-Null

# ---- pending ----
$p = @(Get-PendingFeedbackBatches)
Check ($p.Count -eq 1 -and $p[0].BatchId -eq 'fbb_0000000000000001') "only the valid batch is pending (.tmp-* and bad ones skipped) (got $(@($p | ForEach-Object { $_.BatchId }) -join ','))"
Check ((@($p[0].Apps) -join ',') -eq 'server-map,units') 'target apps come from area.app'

# ---- copy + status ----
$copy = Copy-FeedbackBatch -Pending $p[0]
Check (Test-Path (Join-Path $copy 'items.md')) 'the session copy has items.md'
Check ((Get-Content (Join-Path $copy 'items.md') -Raw) -match 'PRIVATE') 'items.md says the notes are private'
Set-FeedbackStatus -BatchId 'fbb_0000000000000001' -State 'picked-up'
$st = Get-FeedbackStatus -BatchId 'fbb_0000000000000001'
Check ($st -and $st.state -eq 'picked-up' -and "$($st.schema)" -eq '1') 'status file written with schema 1 and the state'
Check (@(Get-ChildItem (Join-Path $script:FbRoot 'status') -Filter '.tmp-*').Count -eq 0) 'no temp status file left behind'
Check (@(Get-PendingFeedbackBatches).Count -eq 1) 'a picked-up batch is still pending (attempt 1 of 2)'
$null = Copy-FeedbackBatch -Pending $p[0]
Check (@(Get-PendingFeedbackBatches -DryRun).Count -eq 0 -and (Get-FeedbackStatus -BatchId 'fbb_0000000000000001').state -eq 'picked-up') 'after 2 attempts the batch is no longer retried (dry run: status untouched)'
Check (@(Get-PendingFeedbackBatches).Count -eq 0) 'after 2 attempts the batch is no longer retried'
$st = Get-FeedbackStatus -BatchId 'fbb_0000000000000001'
Check ($st -and $st.state -eq 'failed' -and $st.reason -eq 'needs-ve' -and "$($st.note)" -match '^planning failed: planning stopped without a result 2 time') "a picked-up batch with no tries left is marked failed + needs-ve, not skipped silently (got $($st.state) / $($st.note))"
Check (@(Get-PendingFeedbackBatches).Count -eq 0) 'a failed batch is not re-planned on its own'
Save-State 'feedback-fbb_0000000000000001' @{ batchId = 'fbb_0000000000000001'; attempts = 0 }
Set-FeedbackStatus -BatchId 'fbb_0000000000000001' -State 'picked-up'

# ---- privacy ----
$sh = Get-NoteShingles
Check ($sh.Count -gt 5) 'note shingles are built from the copied batch'
Check ($null -ne (Test-NoteLeak -Text '// the convert button on the units page is far too small' -Shingles $sh)) 'a code comment quoting a note is a leak'
Check ($null -eq (Test-NoteLeak -Text 'Make the convert button a 44px tap target' -Shingles $sh)) 'a paraphrase is not a leak'
Check ($null -ne (Test-PlanPrivacy -Text 'see ![shot](x.png)' -Shingles $sh)) 'an image in a plan is refused'
Check ($null -ne (Test-PlanPrivacy -Text 'see D:\services\commons-feedback\outbox' -Shingles $sh)) 'a local path in a plan is refused'
Check ($null -ne (Test-PlanPrivacy -Text 'open https://example.org/x' -Shingles $sh)) 'a link in a plan is refused'

# ---- plans ----
$pd = Join-Path $tmp 'home\work\plans\fbb_0000000000000001'; New-Item -ItemType Directory -Path $pd -Force | Out-Null
function Write-Plan { param([string]$App, $Obj) [IO.File]::WriteAllText((Join-Path $pd "$App.json"), ($Obj | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false)) }
Write-Plan 'units' ([ordered]@{ schema = 1; batchId = 'fbb_0000000000000001'; app = 'units'; title = 'Bigger convert button on phones'; summary = 'One tap-target fix on the converter.'; size = 'small'; areas = @('front'); component = 'converter'; order = 1
        parts = @([ordered]@{ id = 'P1'; text = 'Make the convert button a 44px tap target at 390px.'; items = @('fbi_00000000000000a1'); areas = @('front') }) })
$r = Get-FeedbackPlans -Pending $p[0] -PlanDir $pd -Shingles $sh
Check (@($r.Problems | Where-Object { $_ -match 'no plan for target app server-map' }).Count -eq 1) 'a target app without a plan is a problem'
Write-Plan 'server-map' ([ordered]@{ schema = 1; batchId = 'fbb_0000000000000001'; app = 'server-map'; title = 'Legend overlap in dark mode'; summary = 'server map legend overlaps the chart in dark mode'; size = 'small'; areas = @('front'); component = 'legend'; order = 2
        parts = @([ordered]@{ id = 'P1'; text = 'Move the legend below the chart.'; items = @('fbi_00000000000000a2'); areas = @('front') }) })
$r = Get-FeedbackPlans -Pending $p[0] -PlanDir $pd -Shingles $sh
Check (@($r.Problems | Where-Object { $_ -match 'server-map.json: privacy' }).Count -eq 1) 'a plan summary that quotes the note is refused'
Write-Plan 'server-map' ([ordered]@{ schema = 1; batchId = 'fbb_0000000000000001'; app = 'server-map'; title = 'Legend overlap in dark mode'; summary = 'Legend placement fix in the dark theme.'; size = 'small'; areas = @('front'); component = 'legend'; order = 2
        parts = @([ordered]@{ id = 'P1'; text = 'Move the legend below the chart.'; items = @('fbi_00000000000000a2'); areas = @('front') }) })
$r = Get-FeedbackPlans -Pending $p[0] -PlanDir $pd -Shingles $sh
Check (@($r.Problems).Count -eq 0 -and @($r.Plans).Count -eq 2) "two clean plans pass ($(@($r.Problems) -join '; '))"
$u = @($r.Plans | Where-Object { $_.App -eq 'units' })[0]
Check (($u.Labels -contains 'loop:proposal') -and ($u.Labels -contains 'loop:commons') -and ($u.Labels -contains 'app:units') -and ($u.Labels -contains 'area:front') -and ($u.Labels -contains 'size:small')) "labels: loop:proposal, loop:commons, app:<id>, area:*, size ($($u.Labels -join ','))"
Check ($u.Title -ceq 'Commons units: Bigger convert button on phones') "issue title is 'Commons <app>: <title>' ($($u.Title))"
Check ($u.Body -match '- \[x\] \*\*P1\*\*' -and $u.Body -notmatch 'far too small') 'the body lists ticked parts and no note text'

# ---- order, dependencies, merging (loop-deps) ----
$plain = @{ App = 'units'; Order = 1; Of = 1; Component = 'converter'; Deps = @() }
$h = Format-PlanDepsHeader -Plan $plain -BatchId 'fbb_0000000000000001'
Check ($h[0] -ceq '<!-- loop-deps: {"batch":"fbb_0000000000000001","order":1,"of":1,"dependsOn":[],"component":"converter"} -->') "marker, single plan: $($h[0])"
Check ($h[1] -eq '') 'a single plan with no dependency has no step line'
$dep = @{ App = 'agent-loops'; Order = 2; Of = 3; Component = 'header'; Deps = @(@{ Kind = 'sibling'; App = 'ops'; Why = 'shared header' }) }
$h = Format-PlanDepsHeader -Plan $dep -BatchId 'fbb_0000000000000001' -SiblingRefs @{ ops = 'vekbui96/ops-hub#178' }
Check ($h[0] -ceq '<!-- loop-deps: {"batch":"fbb_0000000000000001","order":2,"of":3,"dependsOn":["vekbui96/ops-hub#178"],"component":"header"} -->') "marker with a dependency: $($h[0])"
Check ($h[1] -like '**Step 2 of 3 for this feedback batch: waits for #178 (shared header).**') "step line with a dependency: $($h[1])"
$first = @{ App = 'ops'; Order = 1; Of = 3; Component = 'header'; Deps = @() }
Check ((Format-PlanDepsHeader -Plan $first -BatchId 'fbb_0000000000000001')[1] -eq '**Step 1 of 3 for this feedback batch. Approve this first.**') 'step 1 says approve this first'
$pd2 = Get-PlanDeps -Body "x`n$($h[0])`nbody"
Check ($pd2 -and $pd2.Order -eq 2 -and $pd2.Of -eq 3 -and (@($pd2.DependsOn) -join ',') -eq 'vekbui96/ops-hub#178' -and $pd2.Component -eq 'header') 'Get-PlanDeps reads the marker back'
Check ($null -eq (Get-PlanDeps -Body 'no marker here')) 'no marker: no dependencies'

$pdx = Join-Path $tmp 'home\work\plans\deps'; New-Item -ItemType Directory -Path $pdx -Force | Out-Null
function Write-PlanX { param([string]$Name, $Obj) [IO.File]::WriteAllText((Join-Path $pdx "$Name.json"), ($Obj | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false)) }
function New-PlanX { param([string]$App, [string]$Item, [int]$Order, $DependsOn = @(), [string]$Component = 'legend', $Apps = @(), $Items = $null)
    if (-not $Items) { $Items = @($Item) }
    return [ordered]@{ schema = 1; batchId = 'fbb_0000000000000001'; app = $App; apps = @($Apps); title = "Tidy the $App screen"; summary = 'A neutral summary.'; size = 'small'; component = $Component; order = $Order; dependsOn = @($DependsOn)
        parts = @([ordered]@{ id = 'P1'; text = 'Change the layout and test it.'; items = @($Items); areas = @('front') }) } }
function Get-PlansX { param($Open = @()) return (Get-FeedbackPlans -Pending $p[0] -PlanDir $pdx -Shingles $sh -OpenPlans $Open) }
Write-PlanX 'units' (New-PlanX 'units' 'fbi_00000000000000a1' 2 @(@{ on = 'server-map'; why = 'shared legend' }))
Write-PlanX 'server-map' (New-PlanX 'server-map' 'fbi_00000000000000a2' 1)
$rx = Get-PlansX
Check (@($rx.Problems).Count -eq 0) "sibling dependency with a lower order passes ($(@($rx.Problems) -join '; '))"
Check ((@($rx.Plans | ForEach-Object { $_.App }) -join ',') -eq 'server-map,units') 'plans come back in step order'
$wd = Join-Path $tmp 'home\work'
$null = Publish-FeedbackPlans -Pending $p[0] -Result $rx -FreeSlots 6 -WorkDir $wd -DryRun
$ub = [IO.File]::ReadAllText((Join-Path $wd 'plan-fbb_0000000000000001-units.md'))
Check ($ub -match 'Step 2 of 2 for this feedback batch: waits for #900001 \(shared legend\)') 'published body: the step line names the sibling issue'
$ul = @($ub -split "`n")
Check ($ul[0] -eq '<!-- innovation-loop -->' -and $ul[1] -like '<!-- loop-deps: *' -and $ul[2] -like '**Step 2 of 2*') 'marker and step line sit at the top'
$sb = [IO.File]::ReadAllText((Join-Path $wd 'plan-fbb_0000000000000001-server-map.md'))
Check ($sb -match 'Step 1 of 2 for this feedback batch\. Approve this first\.' -and $sb -match '"dependsOn":\[\]') 'published body: step 1 has no dependency'
Check ($null -eq (Test-NoteLeak -Text $ub -Shingles $sh)) 'the step line and marker quote no note'
Write-PlanX 'units' (New-PlanX 'units' 'fbi_00000000000000a1' 1 @('server-map'))
$rx = Get-PlansX
Check (@($rx.Problems | Where-Object { $_ -match 'orders must be 1\.\.2' }).Count -eq 1) 'two plans with the same order are refused'
Write-PlanX 'units' (New-PlanX 'units' 'fbi_00000000000000a1' 1 @('server-map')); Write-PlanX 'server-map' (New-PlanX 'server-map' 'fbi_00000000000000a2' 2)
$rx = Get-PlansX
Check (@($rx.Problems | Where-Object { $_ -match 'is not lower' }).Count -eq 1) 'a dependency on a later step is refused'
Write-PlanX 'units' (New-PlanX 'units' 'fbi_00000000000000a1' 2 @('#178')); Write-PlanX 'server-map' (New-PlanX 'server-map' 'fbi_00000000000000a2' 1)
$rx = Get-PlansX
Check (@($rx.Problems | Where-Object { $_ -match 'not an open loop:commons plan' }).Count -eq 1) 'a dependency on an issue that is not an open plan is refused'
$rx = Get-PlansX -Open @(@{ Ref = 'vekbui96/ops-hub#178'; Number = 178; Component = 'header'; Apps = @('ops'); Title = 't' })
Check (@($rx.Problems).Count -eq 0 -and @($rx.Plans | Where-Object { $_.App -eq 'units' })[0].Deps[0].Why -eq 'header') "an open plan of an earlier batch is a valid dependency, its component is the reason ($(@($rx.Problems) -join '; '))"
Write-PlanX 'units' (New-PlanX 'units' 'fbi_00000000000000a1' 1 -Component 'Header Bar')
$rx = Get-PlansX
Check (@($rx.Problems | Where-Object { $_ -match 'units.json: component' }).Count -eq 1) 'a component that is not lowercase kebab is refused'
Remove-Item (Join-Path $pdx '*.json')
Write-PlanX 'units' (New-PlanX 'units' '' 1 -Apps @('server-map') -Items @('fbi_00000000000000a1', 'fbi_00000000000000a2'))
$rx = Get-PlansX
$m = @($rx.Plans)[0]
Check (@($rx.Problems).Count -eq 0 -and @($rx.Plans).Count -eq 1 -and ($m.Labels -contains 'app:units') -and ($m.Labels -contains 'app:server-map')) "two apps merged into one plan ($(@($rx.Problems) -join '; '))"
Write-PlanX 'server-map' (New-PlanX 'server-map' 'fbi_00000000000000a2' 2)
Check (@((Get-PlansX).Problems | Where-Object { $_ -match 'a second plan for server-map' }).Count -eq 1) 'an app merged elsewhere cannot have its own plan too'

# ---- the build waits for dependencies (Select-DepsReady) ----
$mk = { param($o, $deps) (Format-PlanDepsHeader -Plan @{ App = 'x'; Order = $o; Of = 3; Component = 'header'; Deps = @($deps | ForEach-Object { @{ Kind = 'ref'; Ref = $_; Why = '' } }) } -BatchId 'fbb_0000000000000001')[0] }
$script:gh = @{
    176 = @{ State = 'OPEN'; Labels = @('approved'); Body = (& $mk 2 @('vekbui96/ops-hub#178')) }
    177 = @{ State = 'OPEN'; Labels = @('approved'); Body = (& $mk 3 @('vekbui96/ops-hub#178')) }
    178 = @{ State = 'OPEN'; Labels = @('approved'); Body = (& $mk 1 @()) }
    150 = @{ State = 'OPEN'; Labels = @('approved'); Body = 'an older plan without a marker' } }
$script:posted = @()
$gi3 = { param($Repo, $Number) return $script:gh[[int]$Number] }
$pc = { param($Number, $Body) $script:posted += [pscustomobject]@{ N = $Number; Body = $Body } }
$sel = Select-DepsReady -Buildable @(176, 177, 178, 150) -GetIssue $gi3 -PostComment $pc
Check ((@($sel.Ready) -join ',') -eq '178,150') "only #178 and the unmarked plan are ready, step order first (got $(@($sel.Ready) -join ','))"
Check (@($sel.Waiting).Count -eq 2 -and @($script:posted).Count -eq 2) 'the two dependants wait, one comment each'
Check (@($script:posted | Where-Object { $_.Body.StartsWith("<!-- claude-agent -->`n") -and $_.Body -match 'waiting for #178' }).Count -eq 2) 'the waiting comment starts with the claude-agent marker and names #178'
$null = Select-DepsReady -Buildable @(176, 177) -GetIssue $gi3 -PostComment $pc
Check (@($script:posted).Count -eq 2) 'a second run posts no second comment'
$script:gh[178] = @{ State = 'CLOSED'; Labels = @('loop:deployed'); Body = (& $mk 1 @()) }
$sel = Select-DepsReady -Buildable @(177, 176) -GetIssue $gi3 -PostComment $pc
Check ((@($sel.Ready) -join ',') -eq '176,177' -and @($script:posted).Count -eq 2) "once #178 shipped both build, in step order (got $(@($sel.Ready) -join ','))"
$script:gh[178] = @{ State = 'CLOSED'; Labels = @('loop:proposal'); Body = (& $mk 1 @()) }
$sel = Select-DepsReady -Buildable @(176) -GetIssue $gi3 -PostComment $pc
Check (@($sel.Ready).Count -eq 0 -and @($script:posted).Count -eq 3 -and $script:posted[2].Body -match 'closed without shipping') 'a dependency closed without shipping: still waits, one new comment saying so'
$gi4 = { param($Repo, $Number) if ([int]$Number -eq 178) { throw 'gh down' }; return $script:gh[[int]$Number] }
$sel = Select-DepsReady -Buildable @(176) -GetIssue $gi4 -PostComment $pc
Check (@($sel.Ready).Count -eq 0) 'a failed dependency check builds nothing (fails closed)'
$op = @(Get-OpenCommonsPlans -ListIssues { @([pscustomobject]@{ number = 178; title = 'Commons ops: header'; body = (& $mk 1 @()); labels = @([pscustomobject]@{ name = 'loop:proposal' }, [pscustomobject]@{ name = 'app:ops' }) }, [pscustomobject]@{ number = 9; title = 'x'; body = ''; labels = @([pscustomobject]@{ name = 'loop:deployed' }) }) })
Check ($op.Count -eq 1 -and $op[0].Ref -eq 'vekbui96/ops-hub#178' -and $op[0].Component -eq 'header' -and (@($op[0].Apps) -join ',') -eq 'ops') 'open plans: proposals only, with apps and component'

$threw = $false; try { $null = Publish-FeedbackPlans -Pending $p[0] -Result $r -FreeSlots 1 -WorkDir (Join-Path $tmp 'home\work') -DryRun } catch { $threw = $true }
Check $threw 'more plans than free slots: nothing is published'
$null = Publish-FeedbackPlans -Pending $p[0] -Result $r -FreeSlots 6 -WorkDir (Join-Path $tmp 'home\work') -DryRun
Check (Test-Path (Join-Path $tmp 'home\work\plan-fbb_0000000000000001-units.md')) 'dry run writes the body files'
Complete-FeedbackPlanning -Pending $p[0] -Refs @('vekbui96/ops-hub#101', 'bad ref')
$st = Get-FeedbackStatus -BatchId 'fbb_0000000000000001'
Check ($st.state -eq 'planned' -and @($st.refs).Count -eq 1) 'planned status keeps only valid refs'
Check (Test-Path (Join-Path $script:FbRoot 'processed\fbb_0000000000000001\batch.json')) 'the planned batch moved to processed\'
Check (@(Get-PendingFeedbackBatches).Count -eq 0) 'a planned batch is no longer pending'

# ---- close-out (done / rejected) ----
Set-FeedbackStatus -BatchId 'fbb_0000000000000001' -State 'planned' -Refs @('vekbui96/ops-hub#101', 'vekbui96/ops-hub#102')
$script:issues = @{ 101 = @{ State = 'CLOSED'; Labels = @('loop:deployed') }; 102 = @{ State = 'OPEN'; Labels = @() } }
$gi = { param($Repo, $Number) return $script:issues[[int]$Number] }
Check (@(Update-FeedbackCloseouts -GetIssue $gi).Count -eq 0 -and (Get-FeedbackStatus -BatchId 'fbb_0000000000000001').state -eq 'planned') 'an open issue keeps the batch planned'
$script:issues[102] = @{ State = 'CLOSED'; Labels = @() }
$co = @(Update-FeedbackCloseouts -GetIssue $gi -DryRun)
Check ($co -contains 'fbb_0000000000000001=done' -and (Get-FeedbackStatus -BatchId 'fbb_0000000000000001').state -eq 'planned') 'dry run reports done without writing'
$null = Update-FeedbackCloseouts -GetIssue $gi
$st = Get-FeedbackStatus -BatchId 'fbb_0000000000000001'
Check ($st.state -eq 'done' -and @($st.refs).Count -eq 2) 'all closed, one shipped: done (refs kept)'
Set-FeedbackStatus -BatchId 'fbb_0000000000000001' -State 'planned' -Refs @('vekbui96/ops-hub#103')
$script:issues[103] = @{ State = 'CLOSED'; Labels = @('loop:proposal') }
$null = Update-FeedbackCloseouts -GetIssue $gi
Check ((Get-FeedbackStatus -BatchId 'fbb_0000000000000001').state -eq 'rejected') 'all closed, none shipped: rejected'
$script:issues[101] = $null
Set-FeedbackStatus -BatchId 'fbb_0000000000000001' -State 'planned' -Refs @('vekbui96/ops-hub#101')
$gi2 = { param($Repo, $Number) throw 'gh down' }
$null = Update-FeedbackCloseouts -GetIssue $gi2
Check ((Get-FeedbackStatus -BatchId 'fbb_0000000000000001').state -eq 'planned') 'a gh failure changes nothing'

# ---- every item outside the Commons loop: zero-part plans, status needs-ve (normal outcome) ----
$pdn = Join-Path $tmp 'home\work\plans\needsve'; New-Item -ItemType Directory -Path $pdn -Force | Out-Null
function Write-PlanN { param([string]$App, $Obj) [IO.File]::WriteAllText((Join-Path $pdn "$App.json"), ($Obj | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false)) }
function New-PlanN { param([string]$App, $NotPlanned) return [ordered]@{ schema = 1; batchId = 'fbb_0000000000000001'; app = $App; title = "Nothing for $App"; summary = 'Outside the loop.'; manual = $true; component = 'ops'; order = 1; parts = @(); notPlanned = @($NotPlanned) } }
Write-PlanN 'units' (New-PlanN 'units' @([ordered]@{ items = @('fbi_00000000000000a1'); reason = 'Outside the Commons loop: the ops hub' }))
$rn = Get-FeedbackPlans -Pending $p[0] -PlanDir $pdn -Shingles $sh
Check (@($rn.Problems | Where-Object { $_ -match 'no plan for target app server-map' }).Count -eq 1 -and @($rn.Problems | Where-Object { $_ -match 'units' }).Count -eq 0) "a zero-part plan with every item notPlanned covers its app ($(@($rn.Problems) -join '; '))"
Write-PlanN 'server-map' (New-PlanN 'server-map' @())
$rn = Get-FeedbackPlans -Pending $p[0] -PlanDir $pdn -Shingles $sh
Check (@($rn.Problems | Where-Object { $_ -match 'server-map.json: no parts: every item' }).Count -eq 1) "a zero-part plan that leaves an item out is refused ($(@($rn.Problems) -join '; '))"
Write-PlanN 'server-map' (New-PlanN 'server-map' @([ordered]@{ items = @('fbi_00000000000000a2'); reason = '' }))
$rn = Get-FeedbackPlans -Pending $p[0] -PlanDir $pdn -Shingles $sh
Check (@($rn.Problems | Where-Object { $_ -match 'has no reason' }).Count -eq 1) 'a notPlanned entry without a reason is refused'
Write-PlanN 'server-map' (New-PlanN 'server-map' @([ordered]@{ items = @('fbi_00000000000000a2'); reason = 'server map legend overlaps the chart in dark mode' }))
$rn = Get-FeedbackPlans -Pending $p[0] -PlanDir $pdn -Shingles $sh
Check (@($rn.Problems | Where-Object { $_ -match 'privacy' }).Count -eq 1) 'a notPlanned reason quoting the note is refused'
Write-PlanN 'server-map' (New-PlanN 'server-map' @([ordered]@{ items = @('fbi_00000000000000a2'); reason = 'Manual / needs Ve: a new dependency' }))
$rn = Get-FeedbackPlans -Pending $p[0] -PlanDir $pdn -Shingles $sh
Check (@($rn.Problems).Count -eq 0 -and @($rn.Plans).Count -eq 0 -and @($rn.NotPlannedItems).Count -eq 2 -and (@($rn.NotPlannedApps) -join ',') -eq 'server-map,units') "all items notPlanned: no plans, no problems ($(@($rn.Problems) -join '; '))"
$threw = $false; try { $null = Publish-FeedbackPlans -Pending $p[0] -Result $rn -FreeSlots 0 -WorkDir (Join-Path $tmp 'home\work') -DryRun } catch { $threw = $true }
Check (-not $threw) 'zero plans need no free slot'
Write-PlanN 'units' (New-PlanX 'units' 'fbi_00000000000000a1' 1)
$rn = Get-FeedbackPlans -Pending $p[0] -PlanDir $pdn -Shingles $sh
Check (@($rn.Problems).Count -eq 0 -and @($rn.Plans).Count -eq 1 -and @($rn.NotPlannedItems) -contains 'fbi_00000000000000a2') "one real plan + one all-notPlanned app: one plan ($(@($rn.Problems) -join '; '))"
$dn = New-Batch -Id 'fbb_0000000000000005' -Submitted '2026-12-04T21:00:00Z'
$pn = @(Get-PendingFeedbackBatches | Where-Object { $_.BatchId -eq 'fbb_0000000000000005' })[0]
$note = Complete-FeedbackNeedsVe -Pending $pn -Apps @('ops') -Items 1
$st = Get-FeedbackStatus -BatchId 'fbb_0000000000000005'
Check ($note -eq 'needs Ve: 1 item(s) outside the Commons loop (ops)') "needs-Ve note ($note)"
Check ($st -and $st.state -eq 'rejected' -and $st.reason -eq 'needs-ve' -and $st.note -eq $note -and @($st.refs).Count -eq 0) 'status: rejected + reason needs-ve + note, no refs'
Check ((Test-Path (Join-Path $script:FbRoot 'processed\fbb_0000000000000005\batch.json')) -and @(Get-PendingFeedbackBatches | Where-Object { $_.BatchId -eq 'fbb_0000000000000005' }).Count -eq 0) 'a needs-Ve batch moves to processed\ and is not re-planned'
$null = Update-FeedbackCloseouts -GetIssue { throw 'not called' }
Check ((Get-FeedbackStatus -BatchId 'fbb_0000000000000005').reason -eq 'needs-ve') 'close-out leaves a needs-Ve batch alone'

# ---- Ops items (2026-12-04): the hub-ui area (ops hub dashboard) is a buildable part, but only for Ops items ----
$hubArea = "$(@($cfg.repos | Where-Object { $_.name -eq $cfg.hubUi.repo } | ForEach-Object { $_.area }) | Select-Object -First 1)"
Check ($hubArea -eq 'hub-ui' -and (@($cfg.hubUi.apps) -join ',') -eq 'ops') "config: ops-hub is area hub-ui for app ops (got '$hubArea')"
$po = [IO.File]::ReadAllText((Join-Path $tmp 'spool\processed\fbb_0000000000000005\batch.json')) | ConvertFrom-Json
$po.items[1].area.app = 'ops'
$pOps = [pscustomobject]@{ BatchId = 'fbb_0000000000000005'; Dir = ''; Batch = $po; Apps = @('ops', 'units'); SubmittedAt = "$($po.submittedAt)"; Attempts = 0 }
$pdo = Join-Path $tmp 'home\work\plans\ops'; New-Item -ItemType Directory -Path $pdo -Force | Out-Null
function Write-PlanO { param([string]$App, $Obj) [IO.File]::WriteAllText((Join-Path $pdo "$App.json"), ($Obj | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false)) }
function New-PlanO { param([string]$App, [string]$Item, [int]$Order, [string[]]$Areas) return [ordered]@{ schema = 1; batchId = 'fbb_0000000000000005'; app = $App; title = "Tidy the $App layout"; summary = 'A layout fix.'; size = 'small'; component = 'tiles'; order = $Order; dependsOn = @()
        parts = @([ordered]@{ id = 'P1'; text = 'Change the layout and test it.'; items = @($Item); areas = @($Areas) }) } }
Write-PlanO 'ops' (New-PlanO 'ops' 'fbi_00000000000000a2' 1 @('hub-ui'))
Write-PlanO 'units' (New-PlanO 'units' 'fbi_00000000000000a1' 2 @('front'))
$ro = Get-FeedbackPlans -Pending $pOps -PlanDir $pdo -Shingles $sh
$opsPlan = @($ro.Plans | Where-Object { $_.App -eq 'ops' })[0]
Check (@($ro.Problems).Count -eq 0 -and $opsPlan -and ($opsPlan.Labels -contains 'area:hub-ui') -and ($opsPlan.Labels -contains 'app:ops') -and ($opsPlan.Labels -contains 'loop:commons') -and ($opsPlan.Labels -contains 'loop:proposal')) "an Ops item planned on hub-ui: labels loop:proposal, loop:commons, app:ops, area:hub-ui ($(@($ro.Problems) -join '; '); $(@($opsPlan.Labels) -join ','))"
Check ($opsPlan.Body -match 'Repos: hub-ui') 'the Ops plan body names the hub-ui repo area'
Write-PlanO 'units' (New-PlanO 'units' 'fbi_00000000000000a1' 2 @('hub-ui'))
$ro = Get-FeedbackPlans -Pending $pOps -PlanDir $pdo -Shingles $sh
Check (@($ro.Problems | Where-Object { $_ -match 'units.json: part 1 uses area hub-ui for an item that is not about ops' }).Count -eq 1) "hub-ui is refused for a non-Ops item ($(@($ro.Problems) -join '; '))"
Write-PlanO 'units' (New-PlanO 'units' 'fbi_00000000000000a1' 2 @('front'))
Write-PlanO 'ops' (New-PlanO 'ops' 'fbi_00000000000000a2' 1 @('front', 'hub-ui'))
$ro = Get-FeedbackPlans -Pending $pOps -PlanDir $pdo -Shingles $sh
Check (@($ro.Problems).Count -eq 0 -and (@($ro.Plans | Where-Object { $_.App -eq 'ops' })[0].Labels -contains 'area:front')) "an Ops item may also touch the Commons Ops tab (front + hub-ui) ($(@($ro.Problems) -join '; '))"

# ---- a refused plan: repair prompt lines, then failed (2026-12-05, fbb_d605: a part over 1200 characters hung the batch) ----
$pdr = Join-Path $tmp 'home\work\plans\repair'; New-Item -ItemType Directory -Path $pdr -Force | Out-Null
$long = [ordered]@{ schema = 1; batchId = 'fbb_0000000000000001'; app = 'units'; title = 'Bigger convert button'; summary = 'A tap target fix.'; size = 'small'; component = 'units-form'; order = 1
    parts = @([ordered]@{ id = 'P1'; text = ('Make the button bigger. ' * 60); items = @('fbi_00000000000000a1'); areas = @('front') }) }
[IO.File]::WriteAllText((Join-Path $pdr 'units.json'), ($long | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
$rr = Get-FeedbackPlans -Pending $p[0] -PlanDir $pdr -Shingles $sh
$rp = @($rr.Problems)
Check (@($rp | Where-Object { $_ -match 'units.json: privacy: longer than 1200' }).Count -eq 1 -and @($rp | Where-Object { $_ -match 'no plan for target app server-map' }).Count -eq 1) "an over-long part is refused with the reasons the repair needs ($($rp -join '; '))"
$rl = @(Format-PlanRepairLines -Problems $rp -Pending $p[0])
$rt = $rl -join "`n"
Check ($rt -match '- REPAIR: ' -and $rt -match 'REPAIR_PROBLEMS: .*longer than 1200' -and $rt -match 'at most 1200 characters') 'the repair prompt carries the problems and the 1200-character rule'
Check ($rt -match 'one plan file per target app \(server-map, units\)' -and $rt -match 'fbi_00000000000000a1=units' -and $rt -match 'fbi_00000000000000a2=server-map') 'the repair prompt lists every target app and every item id'
Check ($rt -notmatch 'far too small to tap' -and $rt -notmatch 'legend overlaps') 'the repair prompt quotes no note text'
$many = @(1..30 | ForEach-Object { "problem $_ " + ('x' * 400) })
$rl2 = @(Format-PlanRepairLines -Problems $many -Pending $p[0]) -join "`n"
Check (($rl2 -split ' \| ').Count -le 20 -and $rl2 -notmatch ('x' * 301)) 'repair problems are capped (20 of at most 300 characters)'
$pa = [pscustomobject]@{ BatchId = 'fbb_0000000000000001'; Kind = 'app-proposal'; Batch = $p[0].Batch; Apps = @() }
Check ((@(Format-PlanRepairLines -Problems @('no proposal.json in PLAN_DIR') -Pending $pa) -join "`n") -match 'exactly ONE file, PLAN_DIR.proposal[.]json') 'an app proposal repair asks for the one proposal.json'
# the repaired plan passes
$long.parts[0].text = 'Make the convert button a 44px tap target and test it.'
[IO.File]::WriteAllText((Join-Path $pdr 'units.json'), ($long | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
Write-PlanX 'server-map' (New-PlanX 'server-map' 'fbi_00000000000000a2' 2) | Out-Null
Copy-Item -LiteralPath (Join-Path $pdx 'server-map.json') -Destination (Join-Path $pdr 'server-map.json') -Force
$rr = Get-FeedbackPlans -Pending $p[0] -PlanDir $pdr -Shingles $sh
Check (@($rr.Problems).Count -eq 0 -and @($rr.Plans).Count -eq 2) "after the repair the plans pass ($(@($rr.Problems) -join '; '))"
# the run's decision after each plan check (run-loop.ps1): one repair, then fail; publish errors fail at once
. "$PSScriptRoot\gate-rules.ps1"
$d = Get-PlanRetryDecision -Problems @('ops.json: privacy: longer than 1200 characters') -RepairTried $false -MinutesLeft 40
Check ($d.Action -eq 'repair' -and $d.Why -match 'longer than 1200') "first refusal: one repair session ($($d.Action))"
$d = Get-PlanRetryDecision -Problems @('ops.json: privacy: longer than 1200 characters') -RepairTried $true -MinutesLeft 40
Check ($d.Action -eq 'fail' -and $d.Why -match '^still refused after a repair session: ops.json') "refused again after the repair: fail ($($d.Why))"
$d = Get-PlanRetryDecision -Problems @('x') -RepairTried $false -MinutesLeft 2
Check ($d.Action -eq 'fail' -and $d.Why -match 'too little time') 'no time left for a repair: fail'
$d = Get-PlanRetryDecision -PublishError 'plans not published: 3 plans but only 1 proposal slot(s) free' -RepairTried $false
Check ($d.Action -eq 'fail' -and $d.Why -eq '3 plans but only 1 proposal slot(s) free') "a publish error is not repaired ($($d.Why))"
$d = Get-PlanRetryDecision -Planned $true -RepairTried $true
Check ($d.Action -eq 'done') 'planned (also after a repair): done'
$d = Get-PlanRetryDecision -Problems @() -RepairTried $false
Check ($d.Action -eq 'repair' -and $d.Why -eq 'no plan and no reason given') 'no plan files and no problem text still gets the repair'
$okSession = [pscustomobject]@{ Kind = 'propose'; Issue = 0; Status = 'OK'; Reason = ''; Ok = $true }
$rr2 = Get-RunResult -Sessions @($okSession) -Problems @('feedback batch fbb_0000000000000001 not planned: still refused after a repair session')
Check ($rr2.Status -eq 'FAILED' -and $rr2.Line -match '^LOOP-RESULT: FAILED feedback batch fbb_0000000000000001 not planned') "a batch left unplanned makes the run FAILED even when the session said OK ($($rr2.Line))"
Check ((Get-RunResult -Sessions @($okSession) -Problems @()).Status -eq 'OK') 'a run without problems stays OK'
# still refused after the repair: failed + needs-ve + a short ASCII note, batch stays in outbox
$fn = Set-FeedbackFailed -BatchId 'fbb_0000000000000001' -Why ("still refused after a repair session: units.json: privacy: longer than 1200 characters; " + ('y' * 400))
$st = Get-FeedbackStatus -BatchId 'fbb_0000000000000001'
Check ($st -and $st.state -eq 'failed' -and $st.reason -eq 'needs-ve' -and "$($st.note)".Length -le 200 -and "$($st.note)" -match '^planning failed: still refused after a repair') "failed status: state failed, reason needs-ve, note <= 200 characters ($("$($st.note)".Length))"
Check ($fn -eq "$($st.note)") 'Set-FeedbackFailed returns the note it wrote'
$null = New-Batch -Id 'fbb_0000000000000007' -Submitted '2026-12-05T01:00:00Z'
Check (@(Get-PendingFeedbackBatches | Where-Object { $_.BatchId -eq 'fbb_0000000000000007' }).Count -eq 1) 'a fresh batch is pending'
$null = Set-FeedbackFailed -BatchId 'fbb_0000000000000007' -Why 'x'
Check (Test-Path (Join-Path $script:FbRoot 'outbox\fbb_0000000000000007\batch.json')) 'a failed batch stays in outbox\ (it can be retried)'
Check (@(Get-PendingFeedbackBatches | Where-Object { $_.BatchId -eq 'fbb_0000000000000007' }).Count -eq 0) 'a failed batch is not picked up again by itself'
$null = Update-FeedbackCloseouts -GetIssue { throw 'not called' }
Check ((Get-FeedbackStatus -BatchId 'fbb_0000000000000001').state -eq 'failed') 'close-out leaves a failed batch alone'
# retry-feedback.ps1: a failed batch is reset (no status, 0 tries) and becomes pending again; a planned one is refused
Save-State 'feedback-fbb_0000000000000007' @{ batchId = 'fbb_0000000000000007'; attempts = 2 }
$rf = Join-Path $PSScriptRoot 'retry-feedback.ps1'
$eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'   # the refusal case writes to stderr
$o1 = & powershell -NoProfile -ExecutionPolicy Bypass -File $rf -BatchId 'fbb_0000000000000007' -SpoolRoot $script:FbRoot -DryRun 2>&1 | Out-String
Check ($LASTEXITCODE -eq 0 -and $o1 -match 'status failed' -and (Get-FeedbackStatus -BatchId 'fbb_0000000000000007').state -eq 'failed') "retry -DryRun reports and changes nothing ($($o1.Trim()))"
$o2 = & powershell -NoProfile -ExecutionPolicy Bypass -File $rf -BatchId 'fbb_0000000000000007' -SpoolRoot $script:FbRoot 2>&1 | Out-String
Check ($LASTEXITCODE -eq 0 -and $null -eq (Get-FeedbackStatus -BatchId 'fbb_0000000000000007') -and [int](Read-State 'feedback-fbb_0000000000000007').attempts -eq 0) "retry clears the status and the try counter ($($o2.Trim()))"
Check (@(Get-PendingFeedbackBatches | Where-Object { $_.BatchId -eq 'fbb_0000000000000007' }).Count -eq 1) 'after a retry the batch is pending again'
Set-FeedbackStatus -BatchId 'fbb_0000000000000007' -State 'planned' -Refs @('vekbui96/ops-hub#9')
$o3 = & powershell -NoProfile -ExecutionPolicy Bypass -File $rf -BatchId 'fbb_0000000000000007' -SpoolRoot $script:FbRoot 2>&1 | Out-String
Check ($LASTEXITCODE -ne 0 -and (Get-FeedbackStatus -BatchId 'fbb_0000000000000007').state -eq 'planned') 'retry refuses a planned batch'
$ErrorActionPreference = $eap

# ---- agent-only apps (consulting, 2026-12-05): refused by the runner before any session, visibly ----
Check ($cfg.feedback.agentOnlyApps -contains 'consulting') 'consulting is an agent-only app in loop.config.json'
function Set-BatchApps { param([string]$Dir, [string]$From, [string]$To)
    $bj = Join-Path $Dir 'batch.json'; [IO.File]::WriteAllText($bj, ([IO.File]::ReadAllText($bj) -replace "`"app`":\s*`"$From`"", "`"app`": `"$To`""), (New-Object Text.UTF8Encoding $false)) }
$dc = New-Batch -Id 'fbb_00000000000000c1' -Submitted '2026-12-05T01:00:00Z'
Set-BatchApps $dc 'server-map' 'consulting'
Check (Test-FeedbackBatch -Dir $dc).Ok 'a batch with a consulting item is still a valid batch (the refusal is a scope rule, not a format error)'
$pdry = @(Get-PendingFeedbackBatches -DryRun)
Check (@($pdry | Where-Object { $_.BatchId -eq 'fbb_00000000000000c1' }).Count -eq 0 -and $null -eq (Get-FeedbackStatus -BatchId 'fbb_00000000000000c1') -and (Test-Path (Join-Path $script:FbRoot 'outbox\fbb_00000000000000c1'))) 'dry run: a consulting batch is not pending and nothing is written'
Check (@($script:FbRefusedNotes | Where-Object { $_ -match 'fbb_00000000000000c1' }).Count -eq 1) 'dry run still reports the refusal'
$pc = @(Get-PendingFeedbackBatches)
Check (@($pc | Where-Object { $_.BatchId -eq 'fbb_00000000000000c1' }).Count -eq 0) 'a batch with a consulting item is never handed to a session'
$stc = Get-FeedbackStatus -BatchId 'fbb_00000000000000c1'
Check ($stc -and $stc.state -eq 'rejected' -and $stc.reason -eq 'needs-ve' -and "$($stc.note)" -match '^needs Ve: app consulting is not handled by the Commons loop' -and "$($stc.note)" -match 'resubmit the other 1 item') "consulting batch: rejected + needs-ve + a note naming the app and the other items ($($stc.note))"
Check ((Test-Path (Join-Path $script:FbRoot 'processed\fbb_00000000000000c1\batch.json')) -and -not (Test-Path (Get-FbCopyDir 'fbb_00000000000000c1'))) 'the refused batch moves to processed\ and is never copied for a session'
Check (@($script:FbRefusedNotes | Where-Object { $_ -match '^feedback batch fbb_00000000000000c1: needs Ve: app consulting' }).Count -eq 1) 'the refusal is returned for the run needsVe line'
Check ("$($stc.note)" -notmatch 'server map legend') 'the note carries no feedback text'
$dc2 = New-Batch -Id 'fbb_00000000000000c2' -Submitted '2026-12-05T01:10:00Z'
Set-BatchApps $dc2 'server-map' 'consulting'; Set-BatchApps $dc2 'units' 'consulting'
$null = @(Get-PendingFeedbackBatches)
$stc2 = Get-FeedbackStatus -BatchId 'fbb_00000000000000c2'
Check ($stc2 -and $stc2.reason -eq 'needs-ve' -and "$($stc2.note)" -match '\(2 item\(s\)\)$') "an all-consulting batch: refused, no resubmit hint ($($stc2.note))"
$null = @(Get-PendingFeedbackBatches)
Check (@($script:FbRefusedNotes).Count -eq 0) 'a refused batch is reported once, not on every run'
Check ((ConvertTo-AppSlug -Name 'Consulting' -BatchId 'fbb_00000000000000c3') -ne 'consulting') 'an app proposal never gets the id consulting'

Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
if ($script:fail) { Write-Host "TEST-FEEDBACK FAIL ($($script:fail) failed, $($script:pass) passed)"; exit 1 }
Write-Host "TEST-FEEDBACK PASS ($($script:pass) checks)"
