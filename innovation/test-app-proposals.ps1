<#
.SYNOPSIS
  Unit tests for app proposals (PROJECT, commons; feedback.ps1 "App proposals"): batch kinds (batchKind), the
  pending batch and session copy, the new-app plan checks and issue body, publishing (stubbed gh), opening the parts
  as slices after approval (and that the kit's spec rules accept them: Get-SpecPlan, Get-ViaSpecDecision, with Make
  public never auto-approved), the build header lines, and the merge-line exceptions (hooks.ps1). A fake spool and
  loop home in TEMP; no network, no gh.
  powershell -ExecutionPolicy Bypass -File innovation\test-app-proposals.ps1
#>
$ErrorActionPreference = 'Stop'
$cfg = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'loop.config.json')) | ConvertFrom-Json
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('loop-ap-test-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $tmp | Out-Null
[Environment]::SetEnvironmentVariable('INNOVATION_LOOP_' + ("$($cfg.project)".ToUpperInvariant() -replace '-', '_') + '_HOME', (Join-Path $tmp 'home'), 'Process')
. "$PSScriptRoot\lib.ps1"
. "$PSScriptRoot\gate-rules.ps1"
. "$PSScriptRoot\hooks.ps1"   # dot-sources feedback.ps1
function Write-Log { param([string]$Message, [string]$Level = 'INFO') }
foreach ($d in 'home\state', 'home\work', 'home\feedback', 'spool\outbox', 'spool\status', 'spool\processed') { New-Item -ItemType Directory -Path (Join-Path $tmp $d) -Force | Out-Null }
$script:FbRoot = Join-Path $tmp 'spool'
$script:fail = 0; $script:pass = 0
function Check { param([bool]$Cond, [string]$What) if ($Cond) { $script:pass++ } else { $script:fail++; Write-Host "FAIL: $What" } }
$hub = $script:HubRepo
$owner = $script:Owner
$mk = $script:Marker

$png = [byte[]](137, 80, 78, 71, 13, 10, 26, 10) + [byte[]](1..40)
$summaryText = 'keep my favourite recipes in one place with tags and a weekly shopping list I can tick off in the shop'
function New-ProposalBatch {
    param([string]$Id, [string]$Visibility = 'public', [int]$Sketches = 1, [hashtable]$Override = @{}, [string]$BatchKind = 'app-proposal', [switch]$AreaApp, [switch]$NoProposal)
    $dir = Join-Path $script:FbRoot "outbox\$Id"
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $items = @()
    for ($i = 1; $i -le $Sketches; $i++) {
        $iid = 'fbi_00000000000000c' + $i
        $f = Join-Path $dir "$iid.png"; [IO.File]::WriteAllBytes($f, $png)
        $h = (Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLowerInvariant()
        $area = $null; if ($AreaApp) { $area = @{ app = 'Bad App!'; part = $null } }
        $items += [ordered]@{ id = $iid; position = $i; note = $(if ($i -eq 1) { 'the list view with big tick boxes' } else { '' }); area = $area; route = '#/'; viewport = 'mobile'
            screenshot = [ordered]@{ file = "$iid.png"; bytes = $png.Length; width = 390; height = 800; sha256 = $h }; createdAt = '2026-12-04T20:00:00Z'; updatedAt = '2026-12-04T20:00:00Z' }
    }
    $prop = [ordered]@{ visibility = $Visibility; name = 'Recipe Box'; summary = $summaryText; audience = 'me'; mustHaves = @('works offline on my phone', 'tags for each recipe') }
    foreach ($k in $Override.Keys) { $prop[$k] = $Override[$k] }
    $b = [ordered]@{ schema = 1; kind = 'commons-feedback-batch'; batchKind = $BatchKind; batchId = $Id; createdAt = '2026-12-04T20:00:00Z'; submittedAt = '2026-12-04T20:00:00Z'; itemCount = $items.Count; items = $items }
    if (-not $NoProposal) { $b.proposal = $prop }
    [IO.File]::WriteAllText((Join-Path $dir 'batch.json'), ($b | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
    return $dir
}

# ---- batch kinds -------------------------------------------------------------------------------------
$v = Test-FeedbackBatch -Dir (New-ProposalBatch -Id 'fbb_00000000000000a1')
Check ($v.Ok -and $v.Kind -eq 'app-proposal') "an app proposal with a sketch (area null) validates ($($v.Why))"
$v = Test-FeedbackBatch -Dir (New-ProposalBatch -Id 'fbb_00000000000000a2' -Sketches 0)
Check ($v.Ok) "an app proposal with no sketches validates ($($v.Why))"
Check (-not (Test-FeedbackBatch -Dir (New-ProposalBatch -Id 'fbb_00000000000000a3' -Override @{ summary = '' })).Ok) 'an incomplete proposal (no summary) is refused'
Check (-not (Test-FeedbackBatch -Dir (New-ProposalBatch -Id 'fbb_00000000000000a4' -Override @{ visibility = 'secret' })).Ok) 'a proposal with an unknown visibility is refused'
Check (-not (Test-FeedbackBatch -Dir (New-ProposalBatch -Id 'fbb_00000000000000a5' -Override @{ mustHaves = @(1..11 | ForEach-Object { "must $_" }) })).Ok) 'more than 10 must-haves are refused'
Check (-not (Test-FeedbackBatch -Dir (New-ProposalBatch -Id 'fbb_00000000000000a6' -BatchKind 'something-else')).Ok) 'an unknown batchKind is refused'
Check (-not (Test-FeedbackBatch -Dir (New-ProposalBatch -Id 'fbb_00000000000000a7' -NoProposal)).Ok) 'an app proposal without its proposal is refused'
Check (-not (Test-FeedbackBatch -Dir (New-ProposalBatch -Id 'fbb_00000000000000a8' -BatchKind 'feedback')).Ok) 'a feedback batch that carries a proposal is refused'
Check (-not (Test-FeedbackBatch -Dir (New-ProposalBatch -Id 'fbb_00000000000000a9' -AreaApp)).Ok) 'a sketch with a sent but invalid area is refused'
$fbOld = [pscustomobject]@{ kind = 'commons-feedback-batch' }; $fbNew = [pscustomobject]@{ kind = 'commons-feedback-batch'; batchKind = 'feedback' }
Check ((Get-FbBatchKind $fbOld) -eq 'feedback' -and (Get-FbBatchKind $fbNew) -eq 'feedback') 'no batchKind (older files) and batchKind feedback are both feedback'
Check ($null -eq (Get-FbBatchKind ([pscustomobject]@{ kind = 'app-proposal' }))) 'kind is the file type: kind app-proposal (not the contract) is refused'
Get-ChildItem (Join-Path $script:FbRoot 'outbox') -Directory | Where-Object { $_.Name -ne 'fbb_00000000000000a1' } | Remove-Item -Recurse -Force

# ---- pending + session copy ----------------------------------------------------------------------------
$p = @(Get-PendingFeedbackBatches)
Check ($p.Count -eq 1 -and $p[0].Kind -eq 'app-proposal' -and $p[0].SlotsNeeded -eq 1 -and @($p[0].Apps).Count -eq 0 -and $p[0].Proposal.name -eq 'Recipe Box') 'a pending proposal: kind, one slot, no target apps, its proposal'
$copy = Copy-FeedbackBatch -Pending $p[0]
$md = Get-Content (Join-Path $copy 'items.md') -Raw
Check ($md -match 'App proposal' -and $md -match 'PRIVATE' -and $md -match 'suggested app id: recipe-box' -and $md -match 'Make public' -and $md -match 'tags for each recipe') 'items.md shows the proposal, the suggested id, the private-first rule and the must-haves'
$sh = Get-NoteShingles
Check ([bool](Test-NoteLeak -Text "UI copy: keep my favourite recipes in one place with tags" -Shingles $sh)) 'the proposal summary is private for the public repos (shingles)'
Check (-not (Test-NoteLeak -Text 'Recipe Box' -Shingles $sh)) 'the app name alone is not a leak (it becomes the app name in code)'

# ---- ids ------------------------------------------------------------------------------------------------
Check ((ConvertTo-AppSlug 'Recipe Box!' 'fbb_0123456789abcdef') -eq 'recipe-box') 'slug from a name'
Check ((ConvertTo-AppSlug '***' 'fbb_0123456789abcdef') -eq 'app-012345') 'a name with no letters gets app-<batch hex>'
Check ((ConvertTo-AppSlug 'Ops' 'fbb_0123456789abcdef') -eq 'app-012345') 'a reserved name is not used as an id'
Check ((ConvertTo-AppSlug ('a' * 60)).Length -le 40) 'slugs are at most 40 characters'
$ex = Get-ExistingAppIds -ListApps { param($r) if ($r -eq 'commons') { @('units', 'server-map') } elseif ($r -eq 'commons-api') { @('feedback', 'units') } else { @('should-not-be-read') } }
Check (($ex -join ',') -eq 'feedback,server-map,units') "existing ids come from commons + commons-api only (got $($ex -join ','))"

# ---- the plan file -> the plan issue ---------------------------------------------------------------------
$pd = Join-Path $tmp 'home\work\plans\fbb_00000000000000a1'; New-Item -ItemType Directory -Path $pd -Force | Out-Null
function New-Part { param([int]$K, [string]$Title, [string[]]$Areas = @('front'), [string]$Size = 'S', [string[]]$Deps = @(), [string[]]$Items = @(), [string]$Text = 'Build it in src/apps/recipe-box/ with a vitest test.')
    [ordered]@{ id = "P$K"; title = $Title; text = $Text; areas = $Areas; size = $Size; dependsOn = $Deps; items = $Items } }
function Write-Proposal { param([object[]]$Parts, [string]$App = 'recipe-box', [hashtable]$Extra = @{}, [object[]]$NotPlanned = @())
    Get-ChildItem $pd -File | Remove-Item -Force
    $o = [ordered]@{ schema = 1; batchId = 'fbb_00000000000000a1'; kind = 'app-proposal'; app = $App; title = 'Recipe box with tags and a shopping list'; summary = 'A private recipe store with tags, then a shopping list built from chosen recipes.'; parts = $Parts; notPlanned = $NotPlanned }
    foreach ($k in $Extra.Keys) { $o[$k] = $Extra[$k] }
    [IO.File]::WriteAllText((Join-Path $pd 'proposal.json'), ($o | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false)) }
$goodParts = @((New-Part 1 'App shell and registry entry' -Items @('fbi_00000000000000c1')), (New-Part 2 'Recipe storage API router' @('api') 'M'), (New-Part 3 'Recipe list with tags' @('front', 'api') 'M' @('P2')))
Write-Proposal $goodParts
$caps = @{ Verdict = 'normal'; Model = 'claude-opus-5-5'; SmallModel = 'claude-sonnet-5-5'; Turns = 150; Minutes = 150; SmallTurns = 100; SmallUsd = 2.5 }
$r = Get-AppProposalPlan -Pending $p[0] -PlanDir $pd -ExistingApps $ex -Caps $caps
Check (@($r.Problems).Count -eq 0) "a good public proposal plan passes ($(@($r.Problems) -join '; '))"
$pl = $r.Plan
Check (@($pl.Parts).Count -eq 4 -and $pl.Parts[3].MakePublic -and $pl.Parts[3].Title -eq 'Make public' -and (@($pl.Parts[3].Deps) -join ',') -eq '1,2,3') 'a public proposal gets a last Make public part that waits for every other part'
Check ((@($pl.Parts[1].Deps) -join ',') -eq '1' -and (@($pl.Parts[2].Deps) -join ',') -eq '1,2') 'every part after P1 waits for the app shell (P1) plus what it names'
foreach ($l in 'loop:proposal', 'loop:spec', 'loop:commons', 'kind:new-app', 'app:recipe-box', 'area:front', 'area:api') { Check ($pl.Labels -contains $l) "plan label $l" }
Check ($pl.Title -eq 'New app recipe-box: Recipe box with tags and a shopping list') "plan title ($($pl.Title))"
Check ($pl.Body -match '(?m)^## Slices' -and $pl.Body -match '(?m)^4\. \*\*Make public\*\*.*needs its own approval') 'the body lists the parts under ## Slices, Make public last'
Check ($pl.Body -match 'keep my favourite recipes' -and $pl.Body -match '> - works offline on my phone') 'the private plan quotes the idea and the must-haves'
Check ($pl.Body -match '## Budget' -and $pl.Body -match '1 small \(claude-sonnet-5-5, up to 100 turns and \$2\.50 each\) and 3 full' -and $pl.Body -match 'Plan budget when planned: normal') 'the budget note counts small and full sessions with their caps'
$dp = Get-PlanDeps -Body $pl.Body
Check ($dp -and $dp.Batch -eq 'fbb_00000000000000a1' -and $dp.Component -eq 'recipe-box' -and $dp.Order -eq 1) 'the plan carries the loop-deps marker (batch, component = app id)'
Check (@(Get-SpecSlices -Body "$mk`n$($pl.Body)").Count -eq 4) 'the kit reads 4 slices from the plan body'
# private: no Make public
$pPriv = $p[0].PSObject.Copy(); $pPriv.Batch = ($p[0].Batch | ConvertTo-Json -Depth 6 | ConvertFrom-Json); $pPriv.Batch.proposal.visibility = 'private'
$rp = Get-AppProposalPlan -Pending $pPriv -PlanDir $pd -ExistingApps $ex
Check (@($rp.Problems).Count -eq 0 -and @($rp.Plan.Parts).Count -eq 3 -and -not @($rp.Plan.Parts | Where-Object { $_.MakePublic }).Count -and $rp.Plan.Body -match 'New app plan \(private\)') 'a private proposal has no Make public part'
# out-of-scope and malformed plans
function Bad { param([string]$What, [string]$Rx) $rb = Get-AppProposalPlan -Pending $p[0] -PlanDir $pd -ExistingApps $ex -TakenApps @('taken-app'); Check ((@($rb.Problems) -join ' | ') -match $Rx) "$What -> refused ($(@($rb.Problems) -join ' | '))" }
Write-Proposal $goodParts -App 'units'; Bad 'an id that already exists' 'already exists'
Write-Proposal $goodParts -App 'taken-app'; Bad 'an id an open plan already uses' 'open loop:commons plan'
Write-Proposal $goodParts -App 'feedback'; Bad 'a reserved id' 'reserved'
Write-Proposal $goodParts -App 'Recipe_Box'; Bad 'an id that is not kebab-case' 'kebab-case'
Write-Proposal @((New-Part 1 'App shell and registry entry' -Items @('fbi_00000000000000c1')), (New-Part 2 'Everything else at once' -Size 'L')); Bad 'a Size L part' 'size must be S or M'
Write-Proposal @((New-Part 1 'App shell and registry entry' -Items @('fbi_00000000000000c1')), (New-Part 2 'Ops dashboard tile' @('hub-ui'))); Bad 'a hub-ui part (hub code stays out)' 'areas must be from'
Write-Proposal @((New-Part 1 'Recipe storage API router' @('api') -Items @('fbi_00000000000000c1'))); Bad 'P1 without the front-end shell' 'P1 must include front'
Write-Proposal @((New-Part 1 'App shell and registry entry' -Deps @('P2') -Items @('fbi_00000000000000c1')), (New-Part 2 'Recipe list with tags')); Bad 'a dependency on a later part' 'earlier part'
Write-Proposal @((New-Part 1 'App shell and registry entry' -Items @('fbi_00000000000000c1')), (New-Part 2 'Make it public for everyone')); Bad 'a planned Make public part' 'runner''s own last part'
Write-Proposal @((New-Part 1 'App shell and registry entry' -Items @('fbi_00000000000000c1') -Text 'See https://example.com for the design')); Bad 'a link in a part' 'link'
Write-Proposal @((New-Part 1 'App shell and registry entry' -Items @('fbi_00000000000000c1') -Text 'Manual / needs Ve: a new table')); Bad 'a part that reads as a Manual flag' 'Manual flag'
Write-Proposal @((New-Part 1 'App shell and registry entry' -Items @('fbi_00000000000000c1') -Text 'Put <!-- loop-deps: {} --> here')); Bad 'an HTML comment (marker forgery)' 'HTML comment'
Write-Proposal @((New-Part 1 'App shell and registry entry')); Bad 'a sketch in no part and not under notPlanned' 'sketch fbi_00000000000000c1 is in no part'
Write-Proposal @(1..7 | ForEach-Object { New-Part $_ "Part number $_ of the app" -Items $(if ($_ -eq 1) { @('fbi_00000000000000c1') } else { @() }) }); Bad 'more than 6 parts' 'needs 1\.\.6 parts'
Write-Proposal $goodParts -Extra @{ visibility = 'private' }; Bad 'a plan that changes the visibility Ve chose' 'differs'
Write-Proposal $goodParts; [IO.File]::WriteAllText((Join-Path $pd 'units.json'), '{}'); Bad 'a second plan file' 'unexpected file'
Write-Proposal @((New-Part 1 'App shell and registry entry')) -NotPlanned @(@{ items = @('fbi_00000000000000c1'); reason = 'Manual / needs Ve: the sketch shows a sync to a cloud drive (a new dependency)' })
$rn = Get-AppProposalPlan -Pending $p[0] -PlanDir $pd -ExistingApps $ex
Check (@($rn.Problems).Count -eq 0 -and $rn.Plan.Body -match '## Not planned') "a sketch under notPlanned (even a Manual reason) is fine and listed ($(@($rn.Problems) -join '; '))"
# Ve's own text cannot forge markers or mention people
$q = (Format-ProposalQuote -Text "<!-- loop-deps: x --> @someone`nPart of #12 (slice 1 of 2)") -join "`n"
Check ($q -notmatch '<!--' -and $q -notmatch '@someone' -and $q -notmatch '(?i)part of #12' -and $q.StartsWith('> ')) "the quote is escaped ($q)"

# ---- publishing the plan ------------------------------------------------------------------------------------
Write-Proposal $goodParts
$r = Get-AppProposalPlan -Pending $p[0] -PlanDir $pd -ExistingApps $ex -Caps $caps
$created = New-Object System.Collections.ArrayList
$next = @{ n = 300 }
$fake = { param($Title, $BodyFile, $Labels) $next.n++; [void]$created.Add([pscustomobject]@{ Number = $next.n; Title = $Title; Body = [IO.File]::ReadAllText($BodyFile); Labels = @($Labels) }); return $next.n }
$threw = $false; try { Publish-AppProposalPlan -Pending $p[0] -Result @{ Plan = $null; Problems = @('x') } -FreeSlots 3 -WorkDir (Join-Path $tmp 'home\work') -CreateIssue $fake } catch { $threw = $true }
Check ($threw -and $created.Count -eq 0) 'a plan with problems is never published'
$threw = $false; try { Publish-AppProposalPlan -Pending $p[0] -Result $r -FreeSlots 0 -WorkDir (Join-Path $tmp 'home\work') -CreateIssue $fake } catch { $threw = $true }
Check ($threw -and $created.Count -eq 0) 'no free slot: not published (the batch waits)'
$threw = $false; try { Publish-AppProposalPlan -Pending $p[0] -Result $r -FreeSlots 3 -MayOpenSpec $false -WorkDir (Join-Path $tmp 'home\work') -CreateIssue $fake } catch { $threw = $true }
Check ($threw -and $created.Count -eq 0) 'another new-app plan awaiting review: not published'
$refs = @(Publish-AppProposalPlan -Pending $p[0] -Result $r -FreeSlots 3 -MayOpenSpec $true -WorkDir (Join-Path $tmp 'home\work') -CreateIssue $fake)
Check ($refs.Count -eq 1 -and $refs[0] -eq "$hub#301" -and $created.Count -eq 1 -and $created[0].Body.StartsWith("$mk`n")) 'published: one issue, the loop marker first'
$st = @(Get-NewAppStates)
Check ($st.Count -eq 1 -and $st[0].app -eq 'recipe-box' -and [int]$st[0].spec -eq 301 -and @($st[0].parts).Count -eq 4 -and $st[0].batchId -eq 'fbb_00000000000000a1') 'the runner remembers the plan''s parts (state newapp-recipe-box)'
Complete-FeedbackPlanning -Pending $p[0] -Refs $refs
Check ((Get-FeedbackStatus 'fbb_00000000000000a1').state -eq 'planned') 'the batch is planned (status file, as for feedback)'

# ---- after approval: the parts become slices ------------------------------------------------------------------
$specIssue = [pscustomobject]@{ number = 301; title = $created[0].Title; state = 'OPEN'; body = $created[0].Body; createdAt = '2026-12-04T21:00:00Z'; author = [pscustomobject]@{ login = $owner }; labels = @(@($created[0].Labels) + 'approved' | ForEach-Object { [pscustomobject]@{ name = $_ } }) }
$plan0 = Get-SpecPlan -Spec $specIssue -Issues @($specIssue) -Owner $owner -Marker $mk
$qStub = [pscustomobject]@{ specs = @([pscustomobject]@{ issue = 301; approved = $true; valid = $plan0.Valid; of = $plan0.Of; toOpen = @($plan0.ToOpen); slices = @($plan0.Slices | ForEach-Object { [pscustomobject]@{ k = $_.K; issue = $_.Issue } }) }) }
Check ($plan0.Valid -and $plan0.Of -eq 4) 'the kit sees an approved plan with 4 slices to open'
$created.Clear()
$op = @(Open-NewAppSlices -Q $qStub -CreateIssue $fake)
Check ($op.Count -eq 4 -and $created.Count -eq 4) "all 4 parts opened at once, in order (got $($op -join ','))"
$byK = @{}; foreach ($c in $created) { $byK[[int]([regex]::Match($c.Body, 'slice (\d+) of').Groups[1].Value)] = $c }
Check ($byK[1].Labels -contains 'size:small' -and $byK[1].Labels -contains 'kind:new-app' -and $byK[1].Labels -contains 'app:recipe-box' -and $byK[1].Labels -notcontains 'loop:spec') 'part 1 (S, front) is a small build with the new-app labels'
Check ($byK[2].Labels -contains 'area:api' -and $byK[2].Labels -notcontains 'size:small') 'an API part is a full build'
Check ($byK[4].Labels -contains 'kind:make-public' -and $byK[4].Labels -notcontains 'size:small' -and $byK[4].Body -match 'needs its own `approved`') 'Make public carries kind:make-public and says it needs its own approval'
$d4 = Get-PlanDeps -Body $byK[4].Body; $d3 = Get-PlanDeps -Body $byK[3].Body; $d1 = Get-PlanDeps -Body $byK[1].Body
Check ((@($d4.DependsOn) -join ',') -eq "$hub#302,$hub#303,$hub#304" -and (@($d3.DependsOn) -join ',') -eq "$hub#302,$hub#303" -and @($d1.DependsOn).Count -eq 0) 'the loop-deps markers point at the parts'' issues'
Check ($byK[1].Title -eq 'New app recipe-box: App shell and registry entry') "part title ($($byK[1].Title))"
Check (-not @($created | Where-Object { $_.Body -match $script:ManualRx }).Count) 'no part body reads as Manual (it would never be built)'
$stNow = Get-FeedbackStatus 'fbb_00000000000000a1'
Check ((@($stNow.refs) -join ',') -eq "$hub#301,$hub#302,$hub#303,$hub#304,$hub#305") "the batch status lists the plan and its parts ($(@($stNow.refs) -join ','))"
# the kit's own spec rules accept the opened parts (title match, body format, order); Make public is never auto-approved
$sliceIssues = @($created | ForEach-Object { [pscustomobject]@{ number = $_.Number; title = $_.Title; state = 'OPEN'; body = $_.Body; createdAt = '2026-12-04T22:00:00Z'; author = [pscustomobject]@{ login = $owner }; labels = @($_.Labels | ForEach-Object { [pscustomobject]@{ name = $_ } }) } })
$all = @($specIssue) + $sliceIssues
$chk = [pscustomobject]@{ buildable = $true; approvedAt = '2026-12-04T21:30:00Z'; reasons = @() }
function Via { param($S) Get-ViaSpecDecision -Slice $S -SliceEditedAt '' -SliceComments @() -SliceApprovalEvents 0 -Spec $specIssue -SpecCheck $chk -SpecComments @() -Issues $all -Owner $owner -Marker $mk }
$v1 = Via ($sliceIssues | Where-Object { $_.number -eq 302 }); $v3 = Via ($sliceIssues | Where-Object { $_.number -eq 304 }); $v4 = Via ($sliceIssues | Where-Object { $_.number -eq 305 })
Check ($v1.Eligible) "part 1 is auto-approved through the plan ($($v1.Reasons -join ' | '))"
Check ($v3.Eligible) "part 3 is auto-approved through the plan ($($v3.Reasons -join ' | '))"
Check (-not $v4.Eligible -and ($v4.Reasons -join ' | ') -match 'Make public step needs its own') "Make public is never auto-approved ($($v4.Reasons -join ' | '))"
Check ((Get-SpecPlan -Spec $specIssue -Issues $all -Owner $owner -Marker $mk).ToOpen.Count -eq 0) 'nothing left to open once every part has an issue'
# partial: a run that stopped after part 2 opens only the rest, with the right dependencies
$created.Clear(); $next.n = 400
$qPart = [pscustomobject]@{ specs = @([pscustomobject]@{ issue = 301; approved = $true; valid = $true; of = 4; toOpen = @(1, 2); slices = @([pscustomobject]@{ k = 1; issue = 302 }, [pscustomobject]@{ k = 2; issue = 303 }, [pscustomobject]@{ k = 3; issue = 0 }, [pscustomobject]@{ k = 4; issue = 0 }) }) }
$op2 = @(Open-NewAppSlices -Q $qPart -CreateIssue $fake)
Check ($op2.Count -eq 2 -and (@((Get-PlanDeps -Body $created[1].Body).DependsOn) -join ',') -eq "$hub#302,$hub#303,$hub#401") "a resumed run opens only the missing parts ($($op2 -join ','))"
# a spec the runner did not publish from a proposal is never sliced here; an unapproved one neither
$created.Clear()
Check (@(Open-NewAppSlices -Q ([pscustomobject]@{ specs = @([pscustomobject]@{ issue = 999; approved = $true; valid = $true; of = 2; toOpen = @(1); slices = @() }) }) -CreateIssue $fake).Count -eq 0 -and $created.Count -eq 0) 'a foreign spec is not sliced by the runner'
Check (@(Open-NewAppSlices -Q ([pscustomobject]@{ specs = @([pscustomobject]@{ issue = 301; approved = $false; valid = $true; of = 4; toOpen = @(1); slices = @() }) }) -CreateIssue $fake).Count -eq 0) 'an unapproved plan opens nothing'

# ---- build header -----------------------------------------------------------------------------------------------
$bl = (Get-NewAppBuildLines -Labels @('loop:proposal', 'kind:new-app', 'app:recipe-box', 'area:front')) -join "`n"
Check ($bl -match 'NEW_APP: recipe-box' -and $bl -match 'plan #301' -and $bl -match 'SKETCHES: .*fbb_00000000000000a1' -and $bl -match 'MAKE_PUBLIC: no') "build header for a new-app step ($bl)"
$bl = (Get-NewAppBuildLines -Labels @('kind:new-app', 'app:recipe-box', 'kind:make-public')) -join "`n"
Check ($bl -match 'MAKE_PUBLIC: yes') 'build header for the Make public step'
Check (@(Get-NewAppBuildLines -Labels @('loop:proposal', 'app:units')).Count -eq 0) 'no new-app lines for a feedback plan'

# ---- merge-line exceptions (hooks.ps1) ----------------------------------------------------------------------
$script:FbShinglesCache = $null
$script:MergeIssueLabels = @()
Check ([bool](Test-MergeLine -File 'src/apps/recipe-box/store.ts' -Line '+  `CREATE TABLE recipe_box_items (')) 'without the new-app labels CREATE TABLE stays refused'
$script:MergeIssueLabels = @('loop:proposal', 'loop:commons', 'kind:new-app', 'app:recipe-box', 'area:api')
Check ($null -eq (Test-MergeLine -File 'src/apps/recipe-box/store.ts' -Line '+  `CREATE TABLE recipe_box_items (')) 'a new app may create its own prefixed table in its folder'
Check ($null -eq (Test-MergeLine -File 'src/apps/recipe-box/store.ts' -Line '+   CREATE INDEX recipe_box_items_tag ON recipe_box_items (tag);')) 'and an index on it'
Check ($null -eq (Test-MergeLine -File 'src/apps/recipe-box/store.ts' -Line '+   CREATE TABLE IF NOT EXISTS "recipe_box_tags" (')) 'IF NOT EXISTS and a quoted name are fine'
Check ([bool](Test-MergeLine -File 'src/apps/recipe-box/store.ts' -Line '+  CREATE TABLE feedback_batches (')) 'another app''s table is refused'
Check ([bool](Test-MergeLine -File 'src/apps/recipe-box/store.ts' -Line '+  CREATE TABLE recipe_box_a (x); DROP TABLE feedback_items;')) 'a DROP on the same line is refused'
Check ([bool](Test-MergeLine -File 'src/apps/recipe-box/store.ts' -Line '+  ALTER TABLE recipe_box_items ADD COLUMN x')) 'ALTER is never excepted'
Check ([bool](Test-MergeLine -File 'src/core/db.ts' -Line '+  CREATE TABLE recipe_box_items (')) 'outside the app folder (core) is refused'
Check ([bool](Test-MergeLine -File 'src/apps/units/store.ts' -Line '+  CREATE TABLE recipe_box_items (')) 'in another app''s folder is refused'
Check ([bool](Test-MergeLine -File 'src/apps/recipe-box/manifest.ts' -Line '+  visibility: "public",')) 'a normal new-app step cannot make the app public'
$script:MergeIssueLabels = @('loop:proposal', 'kind:new-app', 'app:recipe-box', 'kind:make-public', 'area:front')
Check ($null -eq (Test-MergeLine -File 'src/apps/recipe-box/manifest.ts' -Line '+  visibility: "public",')) 'the Make public step may set visibility public in its manifest'
Check ([bool](Test-MergeLine -File 'src/apps/units/manifest.ts' -Line '+  visibility: "public",')) 'but not in another app''s manifest'
Check ([bool](Test-MergeLine -File 'src/apps/recipe-box/parts.ts' -Line '+  export const intro = "keep my favourite recipes in one place with tags";')) 'the proposal text is still refused in code (6+ words)'
$script:MergeIssueLabels = @('loop:proposal', 'kind:new-app', 'app:recipe-box', 'app:units')
Check ([bool](Test-MergeLine -File 'src/apps/recipe-box/store.ts' -Line '+  CREATE TABLE recipe_box_items (')) 'two app labels: no exception'
$script:MergeIssueLabels = @()

Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
if ($script:fail) { Write-Host "TEST-APP-PROPOSALS FAIL ($($script:fail) failed, $($script:pass) passed)"; exit 1 }
Write-Host "TEST-APP-PROPOSALS PASS ($($script:pass) checks)"
