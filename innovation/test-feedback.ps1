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
Check (@(Get-PendingFeedbackBatches).Count -eq 0) 'after 2 attempts the batch is no longer retried'
Save-State 'feedback-fbb_0000000000000001' @{ batchId = 'fbb_0000000000000001'; attempts = 0 }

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
Write-Plan 'units' ([ordered]@{ schema = 1; batchId = 'fbb_0000000000000001'; app = 'units'; title = 'Bigger convert button on phones'; summary = 'One tap-target fix on the converter.'; size = 'small'; areas = @('front')
        parts = @([ordered]@{ id = 'P1'; text = 'Make the convert button a 44px tap target at 390px.'; items = @('fbi_00000000000000a1'); areas = @('front') }) })
$r = Get-FeedbackPlans -Pending $p[0] -PlanDir $pd -Shingles $sh
Check (@($r.Problems | Where-Object { $_ -match 'no plan for target app server-map' }).Count -eq 1) 'a target app without a plan is a problem'
Write-Plan 'server-map' ([ordered]@{ schema = 1; batchId = 'fbb_0000000000000001'; app = 'server-map'; title = 'Legend overlap in dark mode'; summary = 'server map legend overlaps the chart in dark mode'; size = 'small'; areas = @('front')
        parts = @([ordered]@{ id = 'P1'; text = 'Move the legend below the chart.'; items = @('fbi_00000000000000a2'); areas = @('front') }) })
$r = Get-FeedbackPlans -Pending $p[0] -PlanDir $pd -Shingles $sh
Check (@($r.Problems | Where-Object { $_ -match 'server-map.json: privacy' }).Count -eq 1) 'a plan summary that quotes the note is refused'
Write-Plan 'server-map' ([ordered]@{ schema = 1; batchId = 'fbb_0000000000000001'; app = 'server-map'; title = 'Legend overlap in dark mode'; summary = 'Legend placement fix in the dark theme.'; size = 'small'; areas = @('front')
        parts = @([ordered]@{ id = 'P1'; text = 'Move the legend below the chart.'; items = @('fbi_00000000000000a2'); areas = @('front') }) })
$r = Get-FeedbackPlans -Pending $p[0] -PlanDir $pd -Shingles $sh
Check (@($r.Problems).Count -eq 0 -and @($r.Plans).Count -eq 2) "two clean plans pass ($(@($r.Problems) -join '; '))"
$u = @($r.Plans | Where-Object { $_.App -eq 'units' })[0]
Check (($u.Labels -contains 'loop:proposal') -and ($u.Labels -contains 'loop:commons') -and ($u.Labels -contains 'app:units') -and ($u.Labels -contains 'area:front') -and ($u.Labels -contains 'size:small')) "labels: loop:proposal, loop:commons, app:<id>, area:*, size ($($u.Labels -join ','))"
Check ($u.Title -ceq 'Commons units: Bigger convert button on phones') "issue title is 'Commons <app>: <title>' ($($u.Title))"
Check ($u.Body -match '- \[x\] \*\*P1\*\*' -and $u.Body -notmatch 'far too small') 'the body lists ticked parts and no note text'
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

Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
if ($script:fail) { Write-Host "TEST-FEEDBACK FAIL ($($script:fail) failed, $($script:pass) passed)"; exit 1 }
Write-Host "TEST-FEEDBACK PASS ($($script:pass) checks)"
