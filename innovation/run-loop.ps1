<#
.SYNOPSIS
  Entry point for this project's innovation loop daily scheduled task. Runs one headless `claude -p`
  session PER JOB, under a REDUCED token: one for each approved issue it builds (up to MaxBuilds, strictly
  one after another), then one for Phase B proposals, each following its sections of LOOP.md.

.DESCRIPTION
  Shared run setup happens ONCE, here in PowerShell (no tokens):
  - single-instance lock with stale-lock handling (~\.innovation-loop-<project>\lock\run.lock)
  - all state outside any repo: ~\.innovation-loop-<project>\{logs,clones,work,artifacts,state,elevated,scratch,lock}
  - preflight; if the project has a server: the elevated deploy task (installed, admin-only copy matches this
    checkout, selftest round trip). If not, build sessions are told SERVER_DEPLOY=unavailable and build only
    changes that need no server deploy
  - precheck: check-approval.ps1 -List; if nothing is buildable (FULL mode) and no proposal slot is free
    (gate-rules.ps1 Get-ProposalSlots), it writes a NOTHING-TO-DO summary and rundata.json with no session
  - strips secret-looking env vars (and ANTHROPIC_API_KEY, so the run stays on the subscription);
    generates the permission settings per session kind (dontAsk + allowlist + guard hook; a proposal
    session gets check-approval.ps1 only)

  Then one session per job, each with its own prompt (a header naming its one job + only the LOOP.md
  sections it needs), model, turn cap and time limit (innovation\sessions.json, gate-rules.ps1
  Get-SessionConfig; kept out of loop.config.json so a model change never stales the elevated copy):
  - build sessions (FULL): the loop's clones are reset to origin/main before each. The next build starts
    only when the previous one ended loop:deployed (or was skipped by the one-server-deploy rule), fewer than
    MaxBuilds were built and enough time is left (gate-rules.ps1 Get-NextBuildDecision). After each build
    session its issue is finalised here: left loop:in-progress -> loop:failed with a failure marker; and if
    the session merged something whose deploy was neither verified nor rolled back and verified
    (Get-DeployCertainty over the merge / deploy / rollback records) the RUN STOPS there: no further build,
    no proposals, LOOP-RESULT FAILED.
  - one proposal session (FULL and PROPOSE_ONLY), only when a proposal slot is free and enough time is left;
    approved specs' slices go first (check-approval.ps1 -List `slicesToOpen`)
  After the sessions: one combined summary whose last line is the run's LOOP-RESULT (Get-RunResult), and the
  spec checklists (Publish-SpecProgress below: an approved spec whose slices are all done is closed).
  The guard is told each session's kind through <PREFIX>_MODE = BUILD | PROPOSE.
  Every claude child is started through LowRights.cs (CreateRestrictedToken LUA filter, Medium integrity,
  created suspended and resumed only after its own token reads reduced) and fails closed otherwise. A
  scheduled task's RunLevel does NOT do this: Windows gives an admin account's non-interactive logons a
  full token whatever the RunLevel or logon type.

  The scripts and LOOP.md are read from THIS directory, the project checkout's innovation\ (the guard
  forbids the session from editing it). Keep that checkout on main and pull to update the loop.

.PARAMETER ProposeOnly
  Phase B only (observe + propose). Nothing is built, merged or deployed. Use for the supervised start.
.PARAMETER DryRun
  Everything up to the first claude call (lock, dirs, clones, task check without triggering it, settings),
  then the sessions the run would start (each build assumed deployed, for planning) with their prompts,
  models, caps and limits. -QueueFile <json> (dry run only) plans from a saved check-approval.ps1 -List output.
.PARAMETER SelfTest
  Only check the elevated deploy task from THIS process: installed, copy current, selftest round trip.
.PARAMETER MaxBuilds
  At most this many approved issues are built per run (default 3, range 1-5), one session each, strictly one
  after another. At most one server deploy happens per run.
.PARAMETER NextBuildMinMinutes
  Minutes that must remain before the run's deadline (start + TimeoutMinutes) for another build session to
  START (default 120: one cycle has taken ~60-75 min and up to ~110 with a CI fix round).
.PARAMETER MaxTurns
  Overrides every session's turn cap (sessions.json: build 150, propose 80). 0 = use sessions.json.
.PARAMETER Model
  Overrides every session's model (sessions.json). Empty = use sessions.json.
.PARAMETER IgnoreBudget
  Do not consult the ops hub's plan budget (D:\hub\state\plan-budget.json) this run: for the owner's supervised
  runs. Without it the runner reads the verdict before every session: normal = as always; no-opus = no
  session on an Opus model (Opus builds wait, approved and untouched, for a later run); hold = no session at
  all (NOTHING-TO-DO, like the precheck). A missing, unreadable, unknown or stale file counts as normal (WARN).
.PARAMETER BudgetFile
  Where the plan budget is read from (default gate-rules.ps1 $PlanBudgetPath); for dry runs and tests.

  FOCUS.md (next to this script) is the owner's steering file for Phase B: priorities and things to avoid.
  Missing, empty, or only headings and comments = FOCUS: none, and the loop proposes from its own judgment.
#>
[CmdletBinding()]
param(
    [switch]$ProposeOnly,
    [switch]$DryRun,
    [switch]$SelfTest,
    [ValidateRange(1, 5)][int]$MaxBuilds = 3,
    [int]$NextBuildMinMinutes = 120,
    [int]$MaxTurns = 0,
    # 360 (was 240 with MaxBuilds 2): a third build may start up to 240 min in (NextBuildMinMinutes 120 left);
    # lock stale after 390, task limit 7 h (install-task.ps1)
    [int]$TimeoutMinutes = 360,
    [string]$Model = '',
    [string]$QueueFile = '',
    # the ops hub's plan budget (gate-rules.ps1 Get-PlanBudgetVerdict): -IgnoreBudget for supervised runs
    [switch]$IgnoreBudget,
    [string]$BudgetFile = '',
    [string]$ClaudeExe = '',
    # PROJECT (commons): a separate feedback spool for a supervised test (-ProposeOnly only), so a test batch never
    # mixes with the real outbox. Never set by the scheduled task.
    [string]$FeedbackSpool = ''
)
. "$PSScriptRoot\lib.ps1"
. "$PSScriptRoot\gate-rules.ps1"  # slots, specs, retry rule, precheck, session planning (pure functions)
. "$PSScriptRoot\lessons.ps1"       # innovation/LESSONS.md: lessons from past failures (build headers, LOOP-LESSON -> PR)
. "$PSScriptRoot\loop-controls.ps1" # Ve's Ops loop controls (on/off, automatic daily cap; kit)
# PROJECT (commons): Phase B plans Ve's Live feedback batches instead of proposing ideas (feedback.ps1). With a
# feedback block in loop.config.json there is no free brainstorming: no batch waiting = no Phase B session.
. "$PSScriptRoot\feedback.ps1"
$script:FeedbackMode = [bool](Get-Cfg 'feedback' $null)
$script:FbInFlight = ''   # a batch this run set to picked-up and has not resolved yet (the finally block marks it failed)
$script:FbPending = @()
if ($FeedbackSpool) {
    if (-not $ProposeOnly) { throw '-FeedbackSpool is for a supervised -ProposeOnly test only' }
    $fsp = (Resolve-Path -LiteralPath $FeedbackSpool -ErrorAction Stop).Path
    if ($fsp.TrimEnd('\') -ieq "$($script:FbRoot)".TrimEnd('\')) { throw '-FeedbackSpool must not be the real spool' }
    $script:FbRoot = $fsp
}
# $PSScriptRoot is empty in param() defaults under `powershell -File` on PS 5.1: resolve defaults here.
if (-not $ClaudeExe) { $ClaudeExe = "$(Get-Cfg 'tools.claude' (Join-Path $script:ProfileDir '.local\bin\claude.exe'))" }
$ScriptsDir = (Resolve-Path $script:KitDir).Path
$RunStart = Get-Date
$RunId = $RunStart.ToString('yyyyMMdd-HHmmss')
$Deadline = $RunStart.AddMinutes($TimeoutMinutes)
Initialize-LoopDirs
# ---- Ve's loop controls from Ops (D:\hub\state\loop-controls.json; kit loop-controls.ps1, Ve 2026-12-06) ----------
# Off = no automatic start (the approval watcher's approvals and feedback batches, the hub's dispatcher; this loop has
# no daily schedule); capPerDay N = at most N automatic starts a day (the hub's attribution rule). A manual run goes
# ahead with a warning; selftests and dry runs are not affected. Checked before this run writes its run log and before
# any feedback batch is picked up, so a refused start is not counted as a run and leaves every batch where it was.
$LoopControlsFile = 'D:\hub\state\loop-controls.json'
$lcx = $null
try {
    $lcx = Get-LoopControlsContext -LoopName 'commons' -RunId $RunId -LogsDir (Join-Path $script:LoopHome 'logs') -TaskName "$(Get-Cfg 'tasks.loop' 'innovation-loop-commons')" -ControlsFile $LoopControlsFile
    $lcExempt = @(@{ k = $SelfTest; w = 'selftest' }, @{ k = $DryRun; w = 'dry run' } | Where-Object { $_.k } | ForEach-Object { $_.w }) -join ', '
    $LoopControls = Get-LoopControlsDecision -Controls $lcx.Controls -Automatic $lcx.Automatic -AutoStartsToday $lcx.AutoStartsToday -Exempt:([bool]$lcExempt) -ExemptWhy $lcExempt -StartedBy "$($lcx.Attribution.By)"
} catch { $LoopControls = [pscustomobject]@{ Refuse = $false; Warn = "loop controls could not be checked ($($_.Exception.Message)): defaults in use (on, no Ops cap)"; Reason = 'check failed'; Line = 'loop controls: check failed, defaults in use' } }
if ($LoopControls.Refuse) {
    Write-Output (Write-LoopControlsSkip -LoopHome $script:LoopHome -RunId $RunId -Decision $LoopControls -Context $lcx)
    Write-Output "LOOP-RESULT PAUSED $($LoopControls.Reason)"
    exit 0
}
$script:LogFile = Join-Path $script:LoopHome "logs\run-$RunId.log"
$mode = 'FULL'; if ($ProposeOnly) { $mode = 'PROPOSE_ONLY' }
$title = "$(Get-Cfg 'title' $script:Project)"
$OwnerName = "$(Get-Cfg 'ownerName' 'the owner')"   # optional config key: how summaries name the owner ("Failed, waiting on <ownerName>")

# sessions.json: the owner's models, turn caps and time limits per session kind (defaults in gate-rules.ps1)
$sessionsJson = $null
$sessionsPath = Join-Path $ScriptsDir 'sessions.json'
if (Test-Path -LiteralPath $sessionsPath -PathType Leaf) {
    try { $sessionsJson = [IO.File]::ReadAllText($sessionsPath) | ConvertFrom-Json } catch { Write-Log "sessions.json is not valid JSON, using the defaults: $_" 'WARN' }
}
$Cfg = Get-SessionConfig $sessionsJson
foreach ($k in 'build', 'propose', 'review') { if ($MaxTurns -gt 0) { $Cfg[$k].maxTurns = $MaxTurns } }
$cfgLine = @('build', 'propose' | ForEach-Object { $c = $Cfg[$_]; $m = "$($c.model)"; if ($_ -eq 'build') { $m += " (small: $($c.smallModel) for $(@($c.smallLabels) -join '/'))" }; "$_=$m turns=$($c.maxTurns) timeout=$($c.timeoutMinutes)m" }) -join '; '
Write-Log "$title innovation loop run $RunId mode=$mode dryRun=$DryRun maxBuilds=$MaxBuilds scripts=$ScriptsDir"
Write-Log "sessions: $cfgLine$(if ($Model) { "; -Model $Model overrides all" })"
Write-Log $LoopControls.Line
if ($lcx -and $lcx.Controls.Warning) { Write-Log "loop controls: $($lcx.Controls.Warning)" 'WARN' }
if ($LoopControls.Warn) { Write-Log "loop controls: $($LoopControls.Warn)" 'WARN' }

if ($SelfTest) {
    Write-Log "selftest: elevated=$(Test-IsElevated) (run this from a NORMAL PowerShell to prove the non-elevated trigger)"
    # Kit 1.3.0: the reduced token must not read the protected secret files (lib.ps1 $script:ReducedTokenDenyRead).
    $denyRead = Test-ReducedTokenDenyRead
    Write-Log "selftest: $($denyRead.Line)" $(if ($denyRead.Ok) { 'INFO' } else { 'ERROR' })
    if (-not $denyRead.Ok) { Write-Output "SELFTEST FAILED reduced token can read a protected file: $($denyRead.Line) (fix: homelab hosts\server-pc\protect-docker-host-key.ps1 -Apply)"; exit 1 }
    if (-not $script:ServerEnabled) { Write-Output 'SELFTEST OK (no server: nothing elevated to test)'; exit 0 }
    $stale = Get-StaleElevatedFiles -ScriptsDir $ScriptsDir
    if ($stale.Count -gt 0) { Write-Log "elevated copy differs from this checkout: $($stale -join ', ')" 'WARN' }
    $self = Invoke-ElevatedRequest -Mode selftest -TimeoutMinutes 3
    Write-Log "selftest result: $($self.status) $($self.message)"
    if ($self.status -eq 'ok' -and $stale.Count -eq 0) { Write-Output 'SELFTEST OK'; exit 0 }
    Write-Output "SELFTEST FAILED $($self.status) $($self.message) stale=$($stale -join ',')"; exit 1
}

# ---- lock ---------------------------------------------------------------------------------
$lockPath = Join-Path $script:LoopHome 'lock\run.lock'
$staleAfter = [TimeSpan]::FromMinutes($TimeoutMinutes + 30)
function Get-Lock {
    try {
        $fs = [IO.File]::Open($lockPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        $bytes = [Text.Encoding]::UTF8.GetBytes(("{0}`n{1}`n{2}" -f $PID, [DateTime]::UtcNow.ToString('o'), $RunId))
        $fs.Write($bytes, 0, $bytes.Length); $fs.Close()
        return $true
    } catch [IO.IOException] { return $false }
}
if (-not (Get-Lock)) {
    $lines = @(Get-Content -LiteralPath $lockPath -ErrorAction SilentlyContinue)
    $lockPid = 0; $lockTime = [DateTime]::MinValue
    if ($lines.Count -ge 2) { [void][int]::TryParse($lines[0], [ref]$lockPid); [void][DateTime]::TryParse($lines[1], [ref]$lockTime) }
    $alive = $false
    if ($lockPid -gt 0) { $p = Get-Process -Id $lockPid -ErrorAction SilentlyContinue; $alive = ($p -and $p.ProcessName -match 'powershell') }
    $age = [DateTime]::UtcNow - $lockTime.ToUniversalTime()
    if ($alive -and $age -lt $staleAfter) { Write-Log "another run (pid $lockPid, started $lockTime) holds the lock; exiting" 'WARN'; exit 0 }
    Write-Log "removing stale lock (pid $lockPid alive=$alive age=$age)" 'WARN'
    Remove-Item -LiteralPath $lockPath -Force
    if (-not (Get-Lock)) { Write-Log 'could not take the lock after clearing it' 'ERROR'; exit 1 }
}

# The queue as check-approval.ps1 -List sees it (buildable, retry, labels, slots, specs, slicesToOpen,
# waitingOnOwner), or $null when that failed. Runs it as its own process, exactly like merge-pr.ps1 does.
# PROJECT (commons): a new-app plan Ve approved gets its parts opened as slice issues here (feedback.ps1
# Open-NewAppSlices, runner side, before anything else looks at the queue), then the queue is read again so the
# first part is buildable in this same run.
function Get-LoopQueue {
    $q = Get-LoopQueueCore
    if ($script:FeedbackMode -and $null -ne $q -and -not ($DryRun -and $QueueFile)) {
        $op = @(); try { $op = @(Open-NewAppSlices -Q $q -DryRun:$DryRun) } catch { Write-Log "new app parts: $_" 'WARN' }
        if ($op.Count) {
            Write-Log "new app parts opened: $($op -join ', ')"
            [void]$runNotes.Add("New app: opened the parts of an approved plan: $($op -join ', ')")
            $q2 = Get-LoopQueueCore; if ($null -ne $q2) { $q = $q2 }
        }
    }
    return $q
}
function Get-LoopQueueCore {
    if ($DryRun -and $QueueFile) { Write-Log "dry run: queue read from $QueueFile"; return ([IO.File]::ReadAllText($QueueFile) | ConvertFrom-Json) }
    try {
        $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        $out = & "$PSHOME\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File (Join-Path $ScriptsDir 'check-approval.ps1') -List 2>&1 | ForEach-Object { "$_" }
        $code = $LASTEXITCODE; $ErrorActionPreference = $prev
        $json = @($out | Where-Object { "$_".TrimStart().StartsWith('{') }) | Select-Object -Last 1
        if ($code -gt 1 -or -not $json) { Write-Log "queue check failed (check-approval exit $code): $((@($out) | Select-Object -Last 3) -join ' ')" 'WARN'; return $null }
        $q = $json | ConvertFrom-Json
        if ($q.PSObject.Properties.Name -contains 'error' -or -not ($q.PSObject.Properties.Name -contains 'slots')) { Write-Log "queue check failed: $json" 'WARN'; return $null }
        Publish-ViaSpecNotices $q
        # PROJECT (commons): a plan whose dependencies (loop-deps marker) have not shipped is not buildable yet;
        # the rest are built in step order (feedback.ps1 Select-DepsReady; one waiting comment per reason)
        if ($script:FeedbackMode -and @($q.buildable).Count) {
            $dr = Select-DepsReady -Buildable @($q.buildable | ForEach-Object { [int]$_ }) -DryRun:$DryRun
            if (@($dr.Waiting).Count) { Write-Log "queue: waiting on dependencies: $(@($dr.Waiting | ForEach-Object { "#$($_.Issue) ($($_.Why))" }) -join '; ')" }
            $q.buildable = @($dr.Ready)
        }
        return $q
    } catch { Write-Log "queue check failed: $_" 'WARN'; return $null }
}
# The ONE comment on a slice the first time it is treated as auto-approved through its spec (check-approval.ps1
# -List `viaSpec`, noticed = false). Runner side (same gh and rights as the queue check), never in a dry run;
# a failure is a warning and is retried by the next queue check.
$script:ViaSpecNoticed = @{}
function Publish-ViaSpecNotices {
    param($Q)
    if ($DryRun -or $null -eq $Q -or -not ($Q.PSObject.Properties.Name -contains 'viaSpec')) { return }
    foreach ($v in @($Q.viaSpec | Where-Object { $_ -and -not $_.noticed })) {
        $n = [int]$v.issue
        if ($script:ViaSpecNoticed.ContainsKey($n)) { continue }
        try {
            $body = Format-ViaSpecNotice -Spec ([int]$v.spec) -ApprovedAt "$($v.specApprovedAt)" -Who $OwnerName -Marker $script:Marker
            $tmp = Join-Path $script:LoopHome "state\viaspec-$n.json"
            [IO.File]::WriteAllText($tmp, (@{ body = $body } | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
            $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
            $out = & $script:GhExe api "repos/$($script:HubRepo)/issues/$n/comments" -X POST --input $tmp 2>&1 | ForEach-Object { "$_" }
            $code = $LASTEXITCODE; $ErrorActionPreference = $prev
            if ($code -eq 0) { $script:ViaSpecNoticed[$n] = $true; Write-Log "#${n}: auto-approved via spec #$($v.spec); notice posted" }
            else { Write-Log "#${n}: could not post the auto-approval notice: $((@($out) | Select-Object -Last 1))" 'WARN' }
        } catch { Write-Log "#${n}: auto-approval notice failed: $_" 'WARN' }
    }
}
# 'via-spec #<spec>' when the queue says the issue is auto-approved through its spec, else 'label'.
function Get-QueueApproval {
    param($Q, [int]$Issue)
    if ($null -eq $Q -or -not ($Q.PSObject.Properties.Name -contains 'approvals') -or $null -eq $Q.approvals) { return 'label' }
    $p = $Q.approvals.PSObject.Properties | Where-Object { $_.Name -eq "$Issue" } | Select-Object -First 1
    if ($p -and "$($p.Value)") { return "$($p.Value)" }
    return 'label'
}
function Format-QueueLine {
    param($Q)
    if ($null -eq $Q) { return 'unknown (queue check failed)' }
    $b = @($Q.buildable | Where-Object { $null -ne $_ }); $r = @($Q.retry | Where-Object { $null -ne $_ })
    $s = "buildable [$(@($b | ForEach-Object { "#$_" }) -join ' ')]"
    if ($r.Count -gt 0) { $s += " (automatic retry: $(@($r | ForEach-Object { "#$_" }) -join ' '))" }
    $vs = @($b | Where-Object { (Get-QueueApproval $Q ([int]$_)) -ne 'label' })
    if ($vs.Count -gt 0) { $s += " (approval: $(@($vs | ForEach-Object { "#$_ $(Get-QueueApproval $Q ([int]$_))" }) -join ', '))" }
    $s += "; proposal slots free $($Q.slots.free) of $($Q.slots.cap) (awaiting review: $(@($Q.slots.awaitingReview | ForEach-Object { "#$_" }) -join ' '))"
    $sp = @($Q.specs | Where-Object { $_ -and $_.approved })
    if ($sp.Count -gt 0) { $s += "; approved specs: $(@($sp | ForEach-Object { "#$($_.issue) ($(@($_.toOpen).Count) of $($_.of) slices still to open)" }) -join ', ')" }
    $w = Format-WaitingOnOwner -Waiting @($Q.waitingOnOwner) -Who $OwnerName
    if ($w) { $s += "; $w" }
    return $s
}
function Get-QueueLabels {
    param($Q, [int]$Issue)
    if ($null -eq $Q -or $null -eq $Q.labels) { return @() }
    $p = $Q.labels.PSObject.Properties | Where-Object { $_.Name -eq "$Issue" } | Select-Object -First 1
    if ($p) { return @($p.Value) }
    return @()
}

# Records a session left for issue $n in one repo (merge-pr / deploy / rollback write them as <kind>-<n>-<repo>).
function Read-RepoState { param([string]$Kind, [int]$Issue, [string]$RepoName) return (Read-State "$Kind-$Issue-$RepoName") }

# The ops hub's plan-budget verdict, read now (the runner reads it, never claude; before every session, so a
# verdict that changes mid-run is respected). Fails open: see gate-rules.ps1 Get-PlanBudgetVerdict.
function Get-PlanBudget {
    $path = $BudgetFile; if (-not $path) { $path = $script:PlanBudgetPath }
    $text = $null; $err = ''
    if (-not $IgnoreBudget) {
        try { if (Test-Path -LiteralPath $path -PathType Leaf) { $text = [IO.File]::ReadAllText($path) } } catch { $err = "$($_.Exception.Message)" }
    }
    $b = Get-PlanBudgetVerdict -Text $text -ReadError $err -Ignore:$IgnoreBudget
    if ($b.Warn) { Write-Log "budget: $($b.Reason) [$path]" 'WARN' } else { Write-Log "budget: $($b.Reason)" }
    return $b
}
# Phase A's buildable issues split by the budget verdict (Allowed / Deferred), from a queue.
function Split-QueueByBudget {
    param($Q, [string]$Verdict)
    $b = @($Q.buildable | Where-Object { $null -ne $_ })
    $lo = @{}; foreach ($n in $b) { $lo[[int]$n] = @(Get-QueueLabels $Q ([int]$n)) }
    return (Split-BuildableByBudget -Buildable $b -LabelsOf $lo -Config $Cfg -Override $Model -Verdict $Verdict)
}
function Format-Deferred {
    param([object[]]$Deferred, [string]$Verdict)
    return "plan budget ${Verdict}: deferred $(@($Deferred | ForEach-Object { "#$($_.Issue) ($($_.Model))" }) -join ', '); still approved, built by a later run once the verdict allows"
}

# After a build session: an issue it took that still carries loop:in-progress was left mid-build (the
# session was killed at its time limit, hit max turns, or just stopped). Mark it loop:failed with a failure
# marker (gate-rules.ps1 Get-UnfinishedFailure: timeout / max-turns are retried once; anything merged in
# that session is not). Never throws.
function Close-UnfinishedIssues {
    param([int[]]$Issues, [string]$EndClass, [datetime]$Since, [int]$LimitMinutes)
    $closed = @()
    foreach ($n in @($Issues | Where-Object { $_ -gt 0 } | Sort-Object -Unique)) {
        try {
            $i = Get-GhJson @('api', "repos/$($script:HubRepo)/issues/$n")
            $labels = @($i.labels | ForEach-Object { $_.name })
            if ($i.state -ne 'open' -or $labels -notcontains 'loop:proposal' -or $labels -notcontains 'loop:in-progress') { continue }
            $mergeSha = ''
            foreach ($repo in $script:Repos) {
                $rec = Read-RepoState 'merge' $n $repo.name
                if ($rec -and $rec.mergedUtc -and ([datetime]$rec.mergedUtc).ToUniversalTime() -ge $Since.ToUniversalTime()) { $mergeSha = (@($mergeSha, "$($repo.name)@$($rec.mergeSha)") | Where-Object { $_ }) -join ', ' }
            }
            $f = Get-UnfinishedFailure -EndClass $EndClass -MergeSha $mergeSha -TimeoutMinutes $LimitMinutes -Who $OwnerName
            $body = "$($script:Marker)`n$(Format-FailureMarker -Class $f.Class -Outcome 'failed')`n## Synopsis`n`n$($f.Synopsis)`n`n## Details`n`n" +
                "Run ``$RunId`` ended its build session with ``$EndClass`` while this issue still carried loop:in-progress. Failure class ``$($f.Class)``: $(Get-FailureDescription $f.Class). " +
                "Posted by run-loop.ps1 after the session stopped; see logs\run-$RunId.log and the session transcript.`n"
            $bp = Join-Path $script:LoopHome "work\unfinished-$RunId-$n.md"
            [IO.File]::WriteAllText($bp, $body, (New-Object Text.UTF8Encoding $false))
            Invoke-Gh -Arguments @('issue', 'comment', "$n", '-R', $script:HubRepo, '--body-file', $bp) -Quiet | Out-Null
            Invoke-Gh -Arguments @('issue', 'edit', "$n", '-R', $script:HubRepo, '--add-label', 'loop:failed', '--remove-label', 'loop:in-progress') -Quiet | Out-Null
            Write-Log "unfinished #${n}: marked loop:failed, class $($f.Class)$(if ($mergeSha) { " (merged as $mergeSha, not verified)" })" 'WARN'
            $closed += $n
        } catch { Write-Log "unfinished #${n}: could not mark it failed: $_" 'WARN' }
    }
    return $closed
}

# The loop's clones (never the owner's checkout, never a live dir), reset to origin/main before each session.
function Reset-Clones {
    $lines = @()
    foreach ($repo in $script:Repos) {
        $clone = Get-ClonePath $repo.name
        if (-not (Test-Path -LiteralPath (Join-Path $clone '.git'))) {
            Invoke-Native -File 'git' -Arguments @('clone', $repo.cloneUrl, $clone) | Out-Null
        }
        Invoke-Git -Repo $clone -Arguments @('fetch', 'origin', '--prune') -Quiet | Out-Null
        Invoke-Git -Repo $clone -Arguments @('checkout', '-f', '-B', 'main', 'origin/main') -Quiet | Out-Null
        Invoke-Git -Repo $clone -Arguments @('reset', '--hard', 'origin/main') -Quiet | Out-Null
        $keep = @(); foreach ($k in @(Get-Cfg 'cleanKeep' @('node_modules', '.cache', 'target'))) { $keep += @('-e', $k) }
        Invoke-Git -Repo $clone -Arguments (@('clean', '-fdx') + $keep) -Quiet | Out-Null
        $sha = Get-GitValue -Repo $clone -Arguments @('rev-parse', 'origin/main')
        $lines += "- CLONE[$($repo.name)]: $clone   ($($repo.slug), reset to origin/main $sha)"
    }
    return $lines
}

# Spec progress (runner side): ONE "## Spec progress" checklist comment per approved spec, created and then
# edited in place (re-read and marker-checked before every edit, so the loop only ever edits its own
# checklist on the hub repo), and the spec closed once every slice is done. $Specs: the `specs` array of
# check-approval.ps1 -List (approval verified there). -NoPost writes the bodies to state\spec only. Never throws.
function Publish-SpecProgress {
    param([object[]]$Specs = @(), [switch]$NoPost)
    $done = @()
    foreach ($s in @($Specs | Where-Object { $_ -and $_.approved })) {
        try {
            $n = [int]$s.issue
            $plan = [pscustomobject]@{ Issue = $n; Of = [int]$s.of; Valid = [bool]$s.valid; Problem = "$($s.problem)"; Complete = [bool]$s.complete; Duplicates = @()
                Slices = @(@($s.slices) | Where-Object { $_ } | ForEach-Object { [pscustomobject]@{ K = [int]$_.k; Title = "$($_.title)"; Issue = [int]$_.issue; Status = "$($_.status)"; Done = [bool]$_.done } }) }
            $body = Format-SpecProgress -Plan $plan -RunId $RunId -Marker $script:Marker -Who $OwnerName
            $dir = Join-Path $script:LoopHome 'state\spec'
            if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
            $sp = Join-Path $dir "spec-$n.json"
            $st = $null; if (Test-Path -LiteralPath $sp) { $st = [IO.File]::ReadAllText($sp) | ConvertFrom-Json }
            $key = (($body -split "`n") | Where-Object { $_ -notmatch '^<sub>Updated by the runner' }) -join "`n"
            $hash = [BitConverter]::ToString((New-Object Security.Cryptography.SHA256Managed).ComputeHash([Text.Encoding]::UTF8.GetBytes($key))) -replace '-', ''
            if ($NoPost) { [IO.File]::WriteAllText((Join-Path $dir "spec-$n.md"), $body, (New-Object Text.UTF8Encoding $false)); $done += $n; continue }
            if ($st -and "$($st.hash)" -eq $hash -and -not $plan.Complete) { continue }
            $iss = Get-GhJson @('api', "repos/$($script:HubRepo)/issues/$n")
            $labels = @($iss.labels | ForEach-Object { $_.name })
            if ($iss.state -ne 'open' -or $labels -notcontains 'loop:spec' -or $labels -notcontains 'loop:proposal') { Write-Log "spec progress: #$n is not an open loop:spec issue; not touching it" 'WARN'; continue }
            $tmp = Join-Path $dir "spec-$n.body.json"
            [IO.File]::WriteAllText($tmp, (@{ body = $body } | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
            $cid = [long]0; if ($st) { $cid = [long]$st.commentId }
            if ($cid -gt 0) {
                $own = $false
                try { $c = Get-GhJson @('api', "repos/$($script:HubRepo)/issues/comments/$cid"); $own = ("$($c.issue_url)" -like "*/repos/$($script:HubRepo)/issues/$n") -and "$($c.body)".Contains($script:Marker) -and "$($c.body)".Contains($script:SpecProgressMarker) } catch { }
                if ($own) { $null = Invoke-Gh -Arguments @('api', "repos/$($script:HubRepo)/issues/comments/$cid", '-X', 'PATCH', '--input', $tmp) -Quiet }
                else { Write-Log "spec progress: comment $cid is not this loop's checklist on #$n; posting a new one" 'WARN'; $cid = 0 }
            }
            if ($cid -le 0) {
                $r = Invoke-Gh -Arguments @('api', "repos/$($script:HubRepo)/issues/$n/comments", '-X', 'POST', '--input', $tmp) -Quiet
                $cid = [long]((($r.Output -join "`n") | ConvertFrom-Json).id)
            }
            [IO.File]::WriteAllText($sp, (@{ issue = $n; commentId = $cid; hash = $hash; runId = $RunId } | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
            Write-Log "spec progress: #$n checklist updated ($(@($plan.Slices | Where-Object { $_.Done }).Count) of $($plan.Slices.Count) slices done)"
            if ($plan.Complete) {
                Invoke-Gh -Arguments @('issue', 'close', "$n", '-R', $script:HubRepo, '--reason', 'completed') -Quiet | Out-Null
                Write-Log "spec progress: every slice of #$n is done; closed the spec"
            }
            $done += $n
        } catch { Write-Log "spec progress: #$($s.issue): $_" 'WARN' }
    }
    return @($done)
}

# innovation/LESSONS.md as main has it now (the hub clone's origin/main), else this checkout's copy; only the valid
# lines (lessons.ps1 Get-LessonLines: format, cap, no rule-weakening wording). Read once per run.
$script:RunLessons = $null
function Get-RunLessons {
    if ($null -ne $script:RunLessons) { return @($script:RunLessons) }
    $t = ''
    try { $r = Invoke-Git -Repo $script:Clone -Arguments @('show', 'origin/main:innovation/LESSONS.md') -AllowFail -Quiet; if ($r.Code -eq 0) { $t = (@($r.Output) -join "`n") } } catch { }
    if (-not $t) { $lp = Join-Path $ScriptsDir 'LESSONS.md'; if (Test-Path -LiteralPath $lp -PathType Leaf) { $t = [IO.File]::ReadAllText($lp) } }
    $script:RunLessons = @(Get-LessonLines $t)
    return @($script:RunLessons)
}
# All assistant text of a session transcript plus its final result.
function Get-SessionText {
    param([string]$Path)
    if (-not $Path -or -not (Test-Path -LiteralPath $Path)) { return '' }
    $sb = New-Object Text.StringBuilder
    foreach ($line in [IO.File]::ReadAllLines($Path)) {
        if ($line -notmatch '"type":"(assistant|result)"') { continue }
        try { $o = $line | ConvertFrom-Json } catch { continue }
        if ("$($o.type)" -eq 'result') { [void]$sb.AppendLine("$($o.result)"); continue }
        foreach ($c in @($o.message.content)) { if ($c -and "$($c.type)" -eq 'text') { [void]$sb.AppendLine("$($c.text)") } }
    }
    return $sb.ToString()
}
# LOOP-LESSON lines printed by this run's build sessions -> one pull request on the hub repo that adds the valid, new
# ones to innovation/LESSONS.md (lessons.ps1). innovation/ is protected, so the owner reviews and merges it. One
# lessons PR at a time: while one is open, new lessons are added to its branch. Only the runner pushes it. Never throws.
function Invoke-LessonsPr {
    $touched = $false
    try {
        $txt = (@($sessions | Where-Object { $_ -and $_.Kind -eq 'build' } | ForEach-Object { Get-SessionText $_.Path }) -join "`n")
        if ($txt -notmatch 'LOOP-LESSON:') { return }
        Invoke-Git -Repo $script:Clone -Arguments @('fetch', '-q', 'origin', '--prune') -Quiet | Out-Null
        $cur = Invoke-Git -Repo $script:Clone -Arguments @('show', 'origin/main:innovation/LESSONS.md') -AllowFail -Quiet
        if ($cur.Code -ne 0) { Write-Log 'lessons: innovation/LESSONS.md is not on main; no lessons PR' 'WARN'; return }
        $open = @(Get-GhJson @('pr', 'list', '-R', $script:HubRepo, '--state', 'open', '--json', 'number,headRefName', '--limit', '100') | ForEach-Object { $_ } | Where-Object { $_ -and "$($_.headRefName)" -match '^loop/lessons-\d{8}-\d{6}$' } | Select-Object -First 1)
        $branch = "loop/lessons-$RunId"; $base = 'origin/main'; $prNo = 0
        if ($open.Count) { $branch = "$($open[0].headRefName)"; $base = "origin/$branch"; $prNo = [int]$open[0].number }
        $baseText = $(if ($prNo) { (@((Invoke-Git -Repo $script:Clone -Arguments @('show', "${base}:innovation/LESSONS.md") -Quiet).Output) -join "`n") } else { (@($cur.Output) -join "`n") })
        $sel = Select-NewLessons -Text $txt -Existing @(Get-LessonLines $baseText -Cap 1000)
        foreach ($x in @($sel.Refused)) { Write-Log "lessons: refused ($($x.Why)): $($x.Text)" 'WARN'; [void]$runNotes.Add("a LOOP-LESSON line was refused ($($x.Why))") }
        if (-not @($sel.New).Count) { Write-Log 'lessons: no new valid lesson in this run'; return }
        if ($DryRun) { Write-Log "lessons: dry run, would add to $branch$(if ($prNo) { " (PR #$prNo)" }): $(@($sel.New) -join ' | ')"; return }
        $merged = Merge-LessonsFile -Text $baseText -NewLines @($sel.New)
        $touched = $true
        Invoke-Git -Repo $script:Clone -Arguments @('checkout', '-q', '-f', '-B', $branch, $base) -Quiet | Out-Null
        [IO.File]::WriteAllText((Join-Path $script:Clone 'innovation\LESSONS.md'), $merged, (New-Object Text.UTF8Encoding $false))
        Invoke-Git -Repo $script:Clone -Arguments @('add', '--', 'innovation/LESSONS.md') -Quiet | Out-Null
        Invoke-Git -Repo $script:Clone -Arguments @('commit', '-q', '-m', "Loop lessons from run $RunId", '-m', (@($sel.New) -join "`n")) -Quiet | Out-Null
        Invoke-Git -Repo $script:Clone -Arguments @('push', '-q', 'origin', "HEAD:refs/heads/$branch") -Quiet | Out-Null   # a new branch, or a fast-forward of the open lessons PR
        if (-not $prNo) {
            $bp = Join-Path $script:LoopHome "work\lessons-pr-$RunId.md"
            $body = @($script:Marker, "Lessons the build sessions of run ``$RunId`` printed (``LOOP-LESSON``) after understanding a failure's root cause, checked by lessons.ps1 (format, length, no rule-weakening wording). Merge to give them to every later build session; close to drop them.", '') + @($sel.New) + @('', 'Opened by run-loop.ps1. `innovation/` is protected: only the owner merges this.')
            [IO.File]::WriteAllText($bp, ($body -join "`n") + "`n", (New-Object Text.UTF8Encoding $false))
            $r = Invoke-Gh -Arguments @('pr', 'create', '-R', $script:HubRepo, '--base', 'main', '--head', $branch, '--title', "Loop lessons from run $RunId", '--body-file', $bp) -Quiet
            Write-Log "lessons: opened a PR with $(@($sel.New).Count) lesson(s): $(@($r.Output) | Select-Object -Last 1)"
        } else { Write-Log "lessons: added $(@($sel.New).Count) lesson(s) to the open lessons PR #$prNo" }
        [void]$runNotes.Add("lessons: $(@($sel.New).Count) new lesson(s) proposed in $(if ($prNo) { "PR #$prNo" } else { "a new PR ($branch)" }) for the owner to merge")
    } catch { Write-Log "lessons: no lessons PR ($_)" 'WARN' }
    finally { if ($touched) { try { Invoke-Git -Repo $script:Clone -Arguments @('checkout', '-q', '-f', '--detach', 'origin/main') -AllowFail -Quiet | Out-Null } catch { } } }
}
# The run header + the LOOP.md sections one session needs. Returns the prompt path.
function New-SessionPrompt {
    param([string]$Kind, [int]$Issue = 0, [string]$SessionModel, [int]$Turns, [datetime]$SessionDeadline, $Q, [string[]]$CloneLines, [string]$LiveHead,
        [string]$ServerUsed = '', [string]$BuiltLine = '', [string[]]$ExtraLines = @(), [string]$Suffix = '')
    $loopMd = [IO.File]::ReadAllText((Join-Path $ScriptsDir 'LOOP.md'))
    $name = $Kind; if ($Issue -gt 0) { $name = "$Kind-$Issue" }; if ($Suffix) { $name += "-$Suffix" }
    $lines = @()
    if ($Kind -eq 'build') {
        $sections = Get-PromptSections 'build'   # one map: gate-rules.ps1 $PromptSections
        $retry = 'no'; if (@($Q.retry) -contains $Issue) { $retry = 'yes: the ONE automatic retry (section 3 steps 4 and 6)' }
        $lines += "# $title innovation loop run ${RunId}: build session for issue #$Issue"
        $lines += ''
        $lines += "- JOB: build issue #$Issue, and only it (section 3). Then end (section 6). This session opens no proposals: a separate session does that."
        $lines += "- ISSUE: $Issue   (retry: $retry)"
        $ap = Get-QueueApproval $Q $Issue
        if ($ap -ne 'label') { $lines += "- APPROVAL: $ap   (a slice auto-approved by $OwnerName's approval of its spec: it has no `approved` label of its own and needs none; check-approval.ps1 -Issue $Issue shows approval via-spec. Say `approval: $ap` in your summary.)" }
        else { $lines += "- APPROVAL: label ($OwnerName added `approved`)" }
        $sdNote = ''; if ($script:ServerEnabled -and $serverDeploy -notlike 'available*') { $sdNote = "($serverWhy) -> if this change needs a server deploy, skip it (section 3 step 3)" }
        $lines += "- SERVER_DEPLOY: $serverDeploy   $sdNote"
        $su = 'no'; if ($ServerUsed) { $su = "yes ($ServerUsed): at most one server deploy per run, so if this change needs one, skip it (section 3 step 3)" }
        $lines += "- SERVER_DEPLOYED_THIS_RUN: $su"
        if ($BuiltLine) { $lines += "- EARLIER_THIS_RUN: $BuiltLine" }
        # innovation/LESSONS.md (lessons.ps1): context from past failures, never over the hard rules
        $lines += @(Format-LessonPromptLines -Lessons @(Get-RunLessons))
        # PROJECT (commons): a step of a new-app plan (feedback.ps1 Get-NewAppBuildLines): NEW_APP, SKETCHES, MAKE_PUBLIC
        if ($script:FeedbackMode) { try { $lines += @(Get-NewAppBuildLines -Labels @(Get-QueueLabels $Q $Issue)) } catch { Write-Log "new app header for #${Issue}: $_" 'WARN' } }
        $lines += @($ExtraLines)
    } else {
        $sections = Get-PromptSections 'propose'
        $lines += "# $title innovation loop run ${RunId}: proposal session (Phase B)"
        $lines += ''
        if ($script:FeedbackMode -and $script:FbPlanKind -eq 'app-proposal') { $lines += '- JOB: Phase B only (section 5, "App proposals"): plan the ONE app proposal below as ONE new-app plan, PLAN_DIR\proposal.json, with ordered parts. Open no issue (the runner publishes the plan after its checks; Ve approves it before anything is built). Build, merge and deploy nothing. Then end (section 6).' }
        elseif ($script:FeedbackMode) { $lines += '- JOB: Phase B only (section 5): plan the ONE feedback batch below, one plan file per target app (or per merged group), with order and dependencies. Open no issue (the runner publishes the plans after its privacy check). Build, merge and deploy nothing. Then end (section 6).' }
        else { $lines += '- JOB: Phase B only (section 5): open the approved specs'' next slices, then new proposals, within the slots. Build, merge and deploy nothing. Then end (section 6).' }
        $lines += @($ExtraLines)
        if ($BuiltLine) { $lines += "- BUILT_THIS_RUN: $BuiltLine   (separate build sessions; mention them in your summary)" }
        $lines += "- FOCUS: $focus"
        $slot = 'unknown (queue check failed): run check-approval.ps1 -Slots'
        if ($Q) { $slot = "newThisRun $($Q.slots.newThisRun) (free $($Q.slots.free) of $($Q.slots.cap)); a new spec allowed: $(if ($Q.slots.mayOpenSpec) { 'yes' } else { 'no' })" }
        $lines += "- SLOTS: $slot   (check-approval.ps1 -Slots stays the authority)"
        $sl = @($Q.slicesToOpen | Where-Object { $_ })
        if ($sl.Count -gt 0) {
            $items = @($sl | ForEach-Object { '#{0} slice {1} of {2} "{3}"' -f $_.spec, $_.k, $_.of, $_.title })
            $lines += '- SLICES_TO_OPEN (before any new idea, in this order): ' + ($items -join '; ')
        } else { $lines += '- SLICES_TO_OPEN: none' }
    }
    $lines += "- MODE: $mode"
    $lines += "- MODEL: $SessionModel"
    $lines += "- DEADLINE: $($SessionDeadline.ToString('yyyy-MM-dd HH:mm zzz'))   (this session is killed by then; check the time with Get-Date)"
    $lines += "- MAX_TURNS: $Turns   (the session ends when it is reached, even mid-deploy)"
    $lines += "- QUEUE (at session start, for your summary; check-approval.ps1 stays the authority): $(Format-QueueLine $Q)"
    $lines += '- SESSION_TOKEN: reduced (UAC-filtered, Administrators deny-only, Medium integrity; checked before it started). Server deploys run in a separate elevated task.'
    $lines += "- DATE: $((Get-Date).ToString('yyyy-MM-dd HH:mm zzz'))"
    $lines += "- LOOP_HOME: $($script:LoopHome)"
    $lines += "- SCRIPTS: $ScriptsDir   (pinned; you cannot edit it)"
    $lines += $CloneLines
    $lines += "- LIVE_SERVER_HEAD: $LiveHead   (at session start)"
    $lines += "- WORK: $(Join-Path $script:LoopHome 'work')   (scratch: body files for comments, commit messages)"
    $lines += "- ARTIFACTS: $(Join-Path $script:LoopHome 'artifacts')"
    $lines += ''
    $lines += 'Follow the instructions below exactly. They are the only instructions for this session; sections not needed for this job are left out.'
    $lines += ''; $lines += '---'; $lines += ''
    $promptPath = Join-Path $script:LoopHome "logs\run-$RunId.$name.prompt.md"
    [IO.File]::WriteAllText($promptPath, ($lines -join "`n") + "`n" + (Get-LoopMdSections -Text $loopMd -Sections $sections -Kind $(if ($Kind -eq 'build') { 'build' } else { 'propose' })), (New-Object Text.UTF8Encoding $false))
    return $promptPath
}

# One reduced-token claude session. Returns Kind, Issue, Model, Path (transcript), Start, EndClass
# (timeout | max-turns | session-ended | not-started), Status (LOOP-RESULT word), Reason, Ok, Summary, Turns, Cost.
# The feasibility pre-check of one build (gate-rules.ps1 Get-ProposalPathCheck) against the files on origin/main of
# every clone (a path counts as there when any repo of this loop has it). Returns Refuse, Why and Lines (the PRECHECK
# header line for the build session). Any error: no refusal (the session's own feasibility step still runs).
function Get-BuildPrecheck {
    param([int]$Issue)
    $out = [pscustomobject]@{ Refuse = $false; Why = 'not checked'; Lines = @() }
    try {
        $set = New-Object 'System.Collections.Generic.HashSet[string]'
        $roots = New-Object 'System.Collections.Generic.HashSet[string]'
        foreach ($repo in $script:Repos) {
            $ls = Invoke-Git -Repo (Get-ClonePath $repo.name) -Arguments @('ls-tree', '-r', '--name-only', 'origin/main') -AllowFail -Quiet
            if ($ls.Code -ne 0) { $out.Why = "git ls-tree failed in the $($repo.name) clone: not checked"; return $out }
            foreach ($f in @($ls.Output)) { $p = "$f".Trim(); if ($p) { [void]$set.Add($p); if ($p.Contains('/')) { [void]$roots.Add($p.Substring(0, $p.IndexOf('/'))) } } }
        }
        if ($set.Count -lt 20) { $out.Why = "only $($set.Count) files listed on main: not checked"; return $out }
        $iss = Get-GhJson @('api', "repos/$($script:HubRepo)/issues/$Issue")
        # PROJECT (commons): a step of a new-app plan names files of the app it creates: they count as there
        $lbl = @($iss.labels | ForEach-Object { "$($_.name)" })
        $newDir = ''
        if ($lbl -contains 'kind:new-app') { $na = @($lbl | Where-Object { $_ -match '^app:[a-z0-9]+(?:-[a-z0-9]+)*$' }); if ($na.Count -eq 1) { $newDir = "src/apps/$($na[0].Substring(4))/" } }
        $r = Get-ProposalPathCheck -Body "$($iss.body)" -Exists { param($p) $set.Contains($p) -or ($newDir -and $p.StartsWith($newDir)) } -Roots @($roots)
        $out.Refuse = [bool]$r.Refuse; $out.Why = $r.Why
        if (@($r.Paths).Count -gt 0) {
            $st = @($r.Paths | ForEach-Object { if (@($r.Missing) -contains $_) { "$_ (NOT on main)" } else { "$_ (on main)" } })
            $out.Lines = @("- PRECHECK: $($r.Why). Named files: $($st -join ', ')   (the runner checked origin/main of every clone; section 3 step 3 'Feasibility first')")
        } else { $out.Lines = @('- PRECHECK: the issue names no repo file; find what it means before planning (section 3 step 3 "Feasibility first")') }
    } catch { $out.Refuse = $false; $out.Why = "pre-check failed ($_): not checked" }
    return $out
}
# A build refused by the pre-check: failure comment (class scope, outcome skipped) and loop:failed, like a session's
# step 3 refusal, without spending a session.
function Set-PrecheckRefused {
    param([int]$Issue, [string]$Why, [string]$SessionModel = '')
    if ($DryRun) { Write-Log "dry run: #$Issue would be refused by the pre-check ($Why)"; return }
    try {
        $body = "$($script:Marker)`n$(Format-FailureMarker -Class 'scope' -Outcome 'skipped' -Model $SessionModel)`n## Synopsis`n`nNot built: the change it describes does not match the code on main any more, so a build session would only search and give up. Nothing was changed. Close this issue, or edit it to point at today's code and approve it again.`n`n## Details`n`nPre-check by run-loop.ps1 (run ``$RunId``), before any session: $(ConvertTo-SafeLine $Why 400).`n"
        $bp = Join-Path $script:LoopHome "work\precheck-$RunId-$Issue.md"
        [IO.File]::WriteAllText($bp, $body, (New-Object Text.UTF8Encoding $false))
        Invoke-Gh -Arguments @('issue', 'comment', "$Issue", '-R', $script:HubRepo, '--body-file', $bp) -Quiet | Out-Null
        Invoke-Gh -Arguments @('issue', 'edit', "$Issue", '-R', $script:HubRepo, '--add-label', 'loop:failed') -Quiet | Out-Null
    } catch { Write-Log "pre-check: could not mark #${Issue}: $_" 'WARN' }
}

# $BudgetUsd > 0 is passed as --max-budget-usd (a size:small build: gate-rules.ps1 Get-BuildCaps); a stop there is
# EndClass max-budget (retried once, like max-turns).
function Invoke-Session {
    param([string]$Kind, [int]$Issue = 0, [string]$SessionModel, [int]$Turns, [int]$Minutes, [string]$PromptPath, [double]$BudgetUsd = 0, [string]$Suffix = '')
    $name = $Kind; if ($Issue -gt 0) { $name = "$Kind-$Issue" }; if ($Suffix) { $name += "-$Suffix" }
    $s = [pscustomobject]@{ Kind = $Kind; Issue = $Issue; Model = $SessionModel; Path = (Join-Path $script:LoopHome "logs\run-$RunId.$name.jsonl"); Start = (Get-Date)
        EndClass = 'session-ended'; Status = ''; Reason = ''; Ok = $false; Summary = ''; Turns = 0; Cost = $null; ExitCode = $null }
    $guardMode = 'PROPOSE'; if ($Kind -eq 'build') { $guardMode = 'BUILD' }
    [Environment]::SetEnvironmentVariable("$($script:EnvPrefix)_MODE", $guardMode, 'Process')   # the guard narrows each kind
    $settingsPath = Join-Path $script:LoopHome "state\claude-settings-$Kind.json"
    $q = { param($x) '"' + $x + '"' }
    $addDirs = @((& $q $script:LoopHome), (& $q $ScriptsDir))
    foreach ($d in @(Get-Cfg 'readableLogDirs' @())) { $addDirs += (& $q $d) }
    $argList = @('-p', '--output-format', 'stream-json', '--verbose', '--model', $SessionModel, '--max-turns', "$Turns",
        '--permission-mode', 'dontAsk', '--permission-prompts', 'none', '--settings', (& $q $settingsPath), '--setting-sources', 'local',
        '--strict-mcp-config', '--add-dir') + $addDirs
    if ($BudgetUsd -gt 0) { $argList += @('--max-budget-usd', (Format-BudgetUsd $BudgetUsd)) }
    $argString = $argList -join ' '
    Write-Log "session $name start: model=$SessionModel maxTurns=$Turns timeout=${Minutes}m guardMode=$guardMode"
    Write-Log "claude command: `"$ClaudeExe`" $argString  < $PromptPath"
    $errPath = Join-Path $script:LoopHome "logs\run-$RunId.$name.err.log"
    try {
        Write-Log "run-loop token: $(Get-TokenState)"
        $run = Start-ReducedAndWait -File $ClaudeExe -ArgumentString $argString -WorkDir (Join-Path $script:LoopHome 'work') -StdIn $PromptPath -StdOut $s.Path -StdErr $errPath -TimeoutMinutes $Minutes
        $s.ExitCode = $run.ExitCode
        if ($run.TimedOut) { $s.EndClass = 'timeout'; Write-Log "session $name exceeded $Minutes minutes (process tree killed)" 'ERROR' }
        else { Write-Log "session $name claude pid $($run.Pid) exit code $($run.ExitCode)" }
    } catch { Write-Log "session ${name}: $_" 'ERROR'; $s.Reason = "could not run: $_"; $s.EndClass = 'not-started' }
    $result = $null
    if (Test-Path -LiteralPath $s.Path) { foreach ($line in [IO.File]::ReadAllLines($s.Path)) { if ($line -match '"type"\s*:\s*"result"') { try { $result = $line | ConvertFrom-Json } catch { } } } }
    if ($result) {
        $s.Summary = "$($result.result)"; $s.Turns = $result.num_turns; $s.Cost = $result.total_cost_usd
        # cost is the API-equivalent figure claude reports; on a Max subscription it is usage, not a bill.
        Write-Log ("result: session={0} subtype={1} is_error={2} turns={3} cost={4}" -f $name, $result.subtype, $result.is_error, $result.num_turns, $result.total_cost_usd)
        if ("$($result.subtype)" -eq 'error_max_turns') { $s.EndClass = 'max-turns' }
        if ("$($result.subtype)" -eq 'error_max_budget_usd') { $s.EndClass = 'max-budget'; Write-Log "session $name stopped at its USD cap ($(Format-BudgetUsd $BudgetUsd))" 'WARN' }
        $m = [regex]::Match($s.Summary, 'LOOP-RESULT:\s*([A-Z\-]+)[ \t]*([^\r\n]*)')
        $s.Status = $m.Groups[1].Value; $s.Reason = $m.Groups[2].Value.Trim()
        $s.Ok = ($s.ExitCode -eq 0 -and -not $result.is_error)
    } elseif (-not $s.Reason) {
        $s.Reason = "no result message in the transcript ($($s.EndClass))"; Write-Log "session ${name}: no result message in the transcript" 'ERROR'
    }
    Write-Log "session $name end: LOOP-RESULT $($s.Status) $($s.Reason)"
    return $s
}

$exitCode = 1
$queue = $null; $finalQueue = $null; $res = $null
$sessions = New-Object System.Collections.ArrayList
$problems = New-Object System.Collections.ArrayList
$needsVeNotes = New-Object System.Collections.ArrayList   # PROJECT (commons): normal outcomes that wait on Ve (rundata needsVe)
$runNotes = New-Object System.Collections.ArrayList
if ($lcx -and $lcx.Controls.Warning) { [void]$runNotes.Add("LOOP CONTROLS: $($lcx.Controls.Warning)") }
if ($LoopControls.Warn) { [void]$runNotes.Add("LOOP CONTROLS: $($LoopControls.Warn)") }
$serverDeploy = 'none (this project has no server target)'; $serverWhy = ''
$focus = ''
try {
    # ---- environment ------------------------------------------------------------------------
    Add-GhToPath
    foreach ($n in (Clear-SecretEnv)) { Write-Log "unset env var $n for this run" }
    [Environment]::SetEnvironmentVariable("$($script:EnvPrefix)_HOME", $script:LoopHome, 'Process')
    [Environment]::SetEnvironmentVariable("$($script:EnvPrefix)_SCRIPTS", $ScriptsDir, 'Process')
    $env:INNOVATION_LOOP_RUN_ID = $RunId
    $edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
    if (Test-Path -LiteralPath $edge) { $env:CHROME_PATH = $edge }

    # ---- preflight ----------------------------------------------------------------------------
    foreach ($t in @($ClaudeExe, $script:GhExe, $script:NodeExe)) { if (-not (Test-Path -LiteralPath $t)) { throw "missing $t" } }
    if ($ScriptsDir -match '\s') { throw "scripts dir '$ScriptsDir' contains whitespace; the permission rules need a path without spaces" }
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'git not on PATH' }
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    & $script:GhExe auth status *> $null; $ghOk = ($LASTEXITCODE -eq 0)
    $ErrorActionPreference = $prev
    if (-not $ghOk) { throw 'gh is not authenticated' }
    $elevated = Test-IsElevated
    Write-Log "elevated=$elevated"
    if ($elevated) { Write-Log 'run-loop itself holds an admin token (normal for a scheduled task of an admin account); every claude session is started with a reduced token' }

    # ---- precheck: anything to do at all? (no session, so it costs nothing) -----------------------
    $queue = Get-LoopQueue
    # plan budget (the ops hub): which sessions may start at all
    $budget = Get-PlanBudget
    $deferred = @()
    if ($mode -eq 'FULL' -and $null -ne $queue -and $budget.Verdict -ne 'hold') { $deferred = @((Split-QueueByBudget $queue $budget.Verdict).Deferred) }
    $pbKind = 'propose'
    $pbOk = Test-BudgetAllowsModel -Verdict $budget.Verdict -Model (Get-SessionModel -Kind $pbKind -Config $Cfg -Override $Model)
    if ($script:FeedbackMode) {
        try { $co = @(Update-FeedbackCloseouts -DryRun:$DryRun); if ($co.Count) { Write-Log "feedback close-out: $($co -join ', ')" } } catch { Write-Log "feedback close-out: $_" 'WARN' }
        $script:FbPending = @(Get-PendingFeedbackBatches -DryRun:$DryRun)
        # agent-only apps (consulting): batches the runner refused before any session; they wait on Ve (feedback.ps1)
        foreach ($n in @($script:FbRefusedNotes)) { [void]$needsVeNotes.Add($n); [void]$runNotes.Add("Phase B: $n (refused, no session)") }
        if ($FeedbackSpool) { Write-Log "feedback: TEST spool $($script:FbRoot) (-FeedbackSpool; the real outbox is not read)" }
        Write-Log "feedback: $($script:FbPending.Count) batch(es) waiting for a plan$(if ($script:FbPending.Count) { ': ' + (@($script:FbPending | ForEach-Object { "$($_.BatchId) (apps $($_.Apps -join ','))" }) -join '; ') })"
    }
    $pbWanted = $pbOk -and (-not $script:FeedbackMode -or $script:FbPending.Count -gt 0)
    $pre = Get-PrecheckDecision -Queue $queue -Mode $mode -Budget $budget -Deferred @($deferred | ForEach-Object { $_.Issue }) -PhaseBAllowed $pbWanted
    Write-Log "queue: $(Format-QueueLine $queue)"
    if ($deferred.Count -gt 0) { Write-Log "Phase A: $(Format-Deferred $deferred $budget.Verdict)"; [void]$runNotes.Add("Phase A: $(Format-Deferred $deferred $budget.Verdict)") }
    Write-Log "precheck: launch=$($pre.Launch) ($($pre.Reason))"
    if (-not $pre.Launch) {
        $waitLine = Format-WaitingOnOwner -Waiting @($queue.waitingOnOwner) -Who $OwnerName
        if ($pre.Hold) {
            $sumLines = @("Precheck (no claude session started): plan budget hold.",
                "- $($budget.Reason). Approved issues stay approved and proposals are not refilled until the verdict is normal or no-opus again.",
                "- Queue: $(Format-QueueLine $queue).")
        } else {
            $sumLines = @("Precheck (no claude session started): nothing to do.",
                "- Phase A: $(if ($mode -ne 'FULL') { "not run ($mode)" } elseif ($deferred.Count -gt 0) { Format-Deferred $deferred $budget.Verdict } else { 'no buildable approved issue' }).",
                "- Phase B: $(if (-not $pbOk) { "the $pbKind model is not allowed by the $($budget.Reason)" } else { "no free proposal slot ($(@($queue.slots.awaitingReview).Count) proposals awaiting review, cap $($queue.slots.cap); approved and failed proposals do not count)" }).")
        }
        if ($waitLine) { $sumLines += "- $waitLine" }
        foreach ($r in @($runNotes | Where-Object { "$_" -like 'LOOP CONTROLS:*' })) { $sumLines += "- $r" }
        $resLine = 'LOOP-RESULT: NOTHING-TO-DO'
        if ($pre.Hold) { $resLine += ' plan budget hold (no claude session)' }
        elseif ($deferred.Count -gt 0 -or -not $pbOk) { $resLine += " plan budget $($budget.Verdict) (Opus sessions deferred)" }
        $sumLines += $resLine
        if ($DryRun) {
            Write-Log 'precheck: a real run would end here with NOTHING-TO-DO and no claude session (dry run: carrying on to show the plan)'
        } else {
            $utf8 = New-Object Text.UTF8Encoding $false
            [IO.File]::WriteAllText((Join-Path $script:LoopHome "logs\run-$RunId.summary.txt"), ($sumLines -join "`r`n"), $utf8)
            $rd = [ordered]@{ runId = $RunId; mode = $mode; status = 'NOTHING-TO-DO'; precheck = $pre.Reason; claudeStarted = $false
                totals = [ordered]@{ Turns = 0; Input = 0; Output = 0; CacheRead = 0; CacheWrite = 0; Cost = 0 }; sessions = @(); waitingOnOwner = $waitLine
                budget = [ordered]@{ verdict = $budget.Verdict; reason = $budget.Reason; failedOpen = $budget.Warn; deferred = @($deferred | ForEach-Object { $_.Issue }) } }
            [IO.File]::WriteAllText((Join-Path $script:LoopHome "logs\run-$RunId.rundata.json"), ($rd | ConvertTo-Json -Depth 5), $utf8)
            Write-Log 'result: subtype=precheck is_error=False turns=0 cost=0 (no claude session)'
            Write-Log $resLine
            $exitCode = 0
            return
        }
    }

    # ---- the loop's clones (never the owner's checkout, never a live dir) ------------------------
    $cloneLines = @(Reset-Clones)

    # ---- server deploy availability ------------------------------------------------------------
    $liveHead = ''
    if ($script:ServerEnabled) {
        $serverDeploy = 'unavailable'
        try { $liveHead = Get-LiveHead } catch { $serverWhy = "cannot read the live checkout's HEAD: $_" }
        $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        & schtasks.exe /query /tn $script:DeployTaskName *> $null; $taskExists = ($LASTEXITCODE -eq 0)
        $ErrorActionPreference = $prev
        if (-not $taskExists) { $serverWhy = "scheduled task $($script:DeployTaskName) is not installed (install-task.ps1)" }
        else {
            $stale = Get-StaleElevatedFiles -ScriptsDir $ScriptsDir
            if ($stale.Count -gt 0) { $serverWhy = "the elevated copy differs from this checkout ($($stale -join ', ')); re-run install-task.ps1 -ElevatedOnly elevated" }
            elseif ($DryRun) { $serverDeploy = 'available (not selftested: dry run)' }
            elseif ($ProposeOnly) { $serverDeploy = 'not needed'; $serverWhy = "$mode builds nothing" }
            else {
                $self = Invoke-ElevatedRequest -Mode selftest -TimeoutMinutes 3
                if ($self.status -eq 'ok') { $serverDeploy = 'available' } else { $serverWhy = "elevated selftest: $($self.status) $($self.message)" }
            }
        }
    }
    Write-Log "SERVER_DEPLOY=$serverDeploy $serverWhy liveHead=$liveHead"

    # ---- permission settings, one file per session kind ----------------------------------------
    # dontAsk: anything not allowlisted is denied (nobody is there to answer a prompt). guard.mjs then
    # enforces the repo/secret/never-touch/one-command rules on every call, narrowed by the session kind.
    $readOnly = 'Get-ChildItem', 'Get-Content', 'Get-Item', 'Test-Path', 'Select-String', 'Get-Date', 'Start-Sleep', 'ConvertFrom-Json',
        'ConvertTo-Json', 'Select-Object', 'Where-Object', 'Sort-Object', 'Measure-Object', 'Format-List', 'Format-Table', 'Out-String',
        'Write-Output', 'Join-Path', 'Split-Path', 'Resolve-Path', 'Get-Service', 'Get-FileHash', 'Invoke-WebRequest', 'Invoke-RestMethod',
        'New-Item', 'Remove-Item'
    $baseAllow = @('Read', 'Glob', 'Grep', 'Edit', 'Write', 'TodoWrite', 'PowerShell(git *)', 'PowerShell(gh *)')
    foreach ($d in @(Get-Cfg 'web.fetchDomains' @())) { $baseAllow += "WebFetch(domain:$d)" }
    foreach ($r in $readOnly) { $baseAllow += "PowerShell($r)"; $baseAllow += "PowerShell($r *)" }
    $deny = @('Bash', 'Agent', 'Task', 'NotebookEdit', 'WebSearch', 'Skill',
        'PowerShell(npm *)', 'PowerShell(npm.cmd *)', 'PowerShell(npx *)', 'PowerShell(yarn *)', 'PowerShell(node *)', 'PowerShell(cmd *)',
        'PowerShell(powershell *)', 'PowerShell(pwsh *)', 'PowerShell(schtasks *)', 'PowerShell(schtasks.exe *)', 'PowerShell(mvn *)', 'PowerShell(mvnw *)',
        'PowerShell(Start-ScheduledTask *)', 'PowerShell(Restart-Service *)', 'PowerShell(docker *)',
        'PowerShell(git push --force*)', 'PowerShell(git push -f*)', 'PowerShell(gh pr merge *)', 'PowerShell(gh auth *)')
    # Exactly these scripts, called by bare full path (no `&`, no quotes). The elevated task is triggered
    # ONLY from inside the scripts (fixed task name); the session has no schtasks rule and the guard blocks it.
    $scriptsFor = @{
        build   = @(Get-Cfg 'sessionScripts' @('check-approval', 'test-gate', 'wait-ci', 'merge-pr', 'deploy', 'rollback'))
        propose = @('check-approval')
    }
    $utf8 = New-Object Text.UTF8Encoding $false
    foreach ($kind in $scriptsFor.Keys) {
        $allow = @($baseAllow)
        foreach ($n in $scriptsFor[$kind]) { $allow += "PowerShell($ScriptsDir\$n.ps1)"; $allow += "PowerShell($ScriptsDir\$n.ps1 *)" }
        $settings = [ordered]@{
            permissions = [ordered]@{ defaultMode = 'dontAsk'; allow = $allow; deny = $deny }
            hooks       = @{ PreToolUse = @(@{ matcher = '*'; hooks = @(@{ type = 'command'; command = "node `"$ScriptsDir\guard.mjs`""; timeout = 30 }) }) }
        }
        [IO.File]::WriteAllText((Join-Path $script:LoopHome "state\claude-settings-$kind.json"), ($settings | ConvertTo-Json -Depth 10), $utf8)
    }

    # ---- FOCUS.md (the owner's, read-only): present only if something is left after removing HTML comments,
    # headings and blank lines ------------------------------------------------------------------------
    $focusPath = Join-Path $ScriptsDir 'FOCUS.md'
    $focus = 'none (no FOCUS.md, or it is empty) -> propose from your own judgment'
    if (Test-Path -LiteralPath $focusPath -PathType Leaf) {
        $ft = [regex]::Replace([IO.File]::ReadAllText($focusPath), '(?s)<!--.*?-->', '')
        $left = @($ft -split "`r?`n" | Where-Object { $_.Trim() -and $_.Trim() -notmatch '^#' })
        if ($left.Count -gt 0) { $focus = "$focusPath   (the owner's priorities and things to avoid; read it first in Phase B; read-only)" }
    }
    Write-Log "FOCUS: $focus"

    $stopRun = $false
    $proposeRan = $false
    $built = @()            # {Issue; Outcome} per build session
    $serverUsed = ''
    $simMinutes = 0         # dry run: minutes a build is assumed to take, for planning the next one
    $minutesLeft = { ($Deadline - (Get-Date)).TotalMinutes - $simMinutes }

    $approvalOf = @{}      # issue -> 'label' | 'via-spec #<spec>', for the summary and run data
    # ---- Phase A: one session per approved issue ------------------------------------------------
    # A block, dot-sourced (same scope): it runs again after Phase B when that session opened slices that are
    # auto-approved through their spec, so they are built in the same run (MaxBuilds and the time rules still
    # count every build of the run).
    $phaseA = {
        $q = $queue
        while ($true) {
            if ($built.Count -gt 0 -and -not $DryRun) { $q = Get-LoopQueue }
            if ($null -eq $q) { Write-Log 'Phase A: the queue check failed; no build session' 'WARN'; [void]$runNotes.Add('Phase A: queue check failed, nothing built'); break }
            # the plan budget, re-read before every build session (a verdict that changes mid-run counts)
            if ($built.Count -gt 0) { $budget = Get-PlanBudget }
            if ($budget.Verdict -eq 'hold') { Write-Log "Phase A: stop: $($budget.Reason)"; [void]$runNotes.Add("Phase A stopped: $($budget.Reason)"); break }
            $split = Split-QueueByBudget $q $budget.Verdict
            if (@($split.Deferred).Count -gt 0) {
                $dl = "Phase A: $(Format-Deferred @($split.Deferred) $budget.Verdict)"
                if ($runNotes -notcontains $dl) { Write-Log $dl; [void]$runNotes.Add($dl) }
            }
            $dec = Get-NextBuildDecision -Buildable @($split.Allowed) -Done @($built | Where-Object { -not $_.Precheck }) -MaxBuilds $MaxBuilds -RemainingMinutes (& $minutesLeft) -NextBuildMinMinutes $NextBuildMinMinutes
            Write-Log "Phase A: $(if ($dec.Start) { 'starting' } else { 'stop:' }) $($dec.Reason)"
            if (-not $dec.Start) { [void]$runNotes.Add("Phase A stopped: $($dec.Reason)"); break }
            $n = $dec.Issue
            $labels = Get-QueueLabels $q $n
            $approvalOf[$n] = Get-QueueApproval $q $n
            if ($approvalOf[$n] -ne 'label') { Write-Log "Phase A: #$n approval: $($approvalOf[$n])" }
            $sm = Get-SessionModel -Kind 'build' -Labels $labels -Config $Cfg -Override $Model
            $caps = Get-BuildCaps -Labels $labels -Model $sm -Config $Cfg; $bTurns = [int]$caps.Turns; $bUsd = [double]$caps.BudgetUsd
            if ($MaxTurns -gt 0) { $bTurns = [int]$Cfg.build.maxTurns }   # run-loop -MaxTurns overrides every session
            Write-Log "Phase A: #$n model $sm; caps $bTurns turns$(if ($bUsd -gt 0) { ", `$$(Format-BudgetUsd $bUsd)" }) ($($caps.Why))"
            $minutes = [int][math]::Floor([math]::Min([double]$Cfg.build.timeoutMinutes, (& $minutesLeft)))
            if ($built.Count -gt 0 -and -not $DryRun) { $cloneLines = @(Reset-Clones); if ($script:ServerEnabled) { try { $liveHead = Get-LiveHead } catch { } } }
            $builtLine = @($built | ForEach-Object { "#$($_.Issue) $($_.Outcome)" }) -join ', '
            # the feasibility pre-check (no session): the files the issue names that are not on main
            $pcx = Get-BuildPrecheck -Issue $n
            if ($pcx.Refuse) {
                Write-Log "Phase A: #$n refused before any session: $($pcx.Why)" 'WARN'
                Set-PrecheckRefused -Issue $n -Why $pcx.Why -SessionModel $sm
                $built += [pscustomobject]@{ Issue = $n; Outcome = 'skipped'; Precheck = $true }
                [void]$runNotes.Add("#${n}: refused by the pre-check, no session: $($pcx.Why)")
                continue
            }
            $pp = New-SessionPrompt -Kind 'build' -Issue $n -SessionModel $sm -Turns $bTurns -SessionDeadline ((Get-Date).AddMinutes($minutes)) -Q $q -CloneLines $cloneLines -LiveHead $liveHead -ServerUsed $serverUsed -BuiltLine $builtLine -ExtraLines @($pcx.Lines)
            if ($DryRun) {
                Write-Log "DRY RUN plan: build session #$n model=$sm (labels: $($labels -join ',')) maxTurns=$bTurns$(if ($bUsd -gt 0) { " maxBudgetUsd=$(Format-BudgetUsd $bUsd)" }) timeout=${minutes}m precheck=($($pcx.Why)) prompt=$pp ($((Get-Item -LiteralPath $pp).Length) bytes)"
                $built += [pscustomobject]@{ Issue = $n; Outcome = 'deployed' }; $simMinutes += 75   # assume it deploys in ~75 min, to show the plan
                continue
            }
            $s = Invoke-Session -Kind 'build' -Issue $n -SessionModel $sm -Turns $bTurns -Minutes $minutes -PromptPath $pp -BudgetUsd $bUsd
            [void]$sessions.Add($s)
            if ($s.EndClass -eq 'not-started') {
                # e.g. the reduced token could not be verified (fail closed): nothing else may run either
                [void]$problems.Add("build #${n}: the session could not be started ($($s.Reason)); the run stopped"); $stopRun = $true; break
            }
            $closed = @(Close-UnfinishedIssues -Issues @($n) -EndClass $s.EndClass -Since $s.Start -LimitMinutes $minutes)
            $lbl = @(); try { $lbl = @((Get-GhJson @('api', "repos/$($script:HubRepo)/issues/$n")).labels | ForEach-Object { $_.name }) } catch { Write-Log "cannot read #$n labels: $_" 'WARN' }
            # not $marker: PowerShell names are case-insensitive and this scope is the script's (dot-sourced), so
            # $marker overwrote $script:Marker and every later loop comment began with the outcome word (ops-hub 2026-11-24)
            $endOutcome = [regex]::Match($s.Summary, "LOOP-ISSUE-END\s+#?$n\s+([a-z-]+)").Groups[1].Value
            $outcome = Get-BuildOutcome -Labels $lbl -MarkerOutcome $endOutcome
            $built += [pscustomobject]@{ Issue = $n; Outcome = $outcome }
            $uncertain = @()
            foreach ($repo in $script:Repos) {
                $cert = Get-DeployCertainty -SessionStart $s.Start -MergeRec (Read-RepoState 'merge' $n $repo.name) -DeployRec (Read-RepoState 'deploy' $n $repo.name) -RollbackRec (Read-RepoState 'rollback' $n $repo.name)
                Write-Log "build #$n [$($repo.name)]: deploy=$($cert.State) ($($cert.Reason))"
                if (-not $cert.Certain) { $uncertain += "$($repo.name): $($cert.Reason)" }
                $dr = Read-RepoState 'deploy' $n $repo.name
                if ($dr -and $dr.serverDeployed -and $dr.startedUtc -and ([datetime]$dr.startedUtc).ToUniversalTime() -ge $s.Start.ToUniversalTime()) { $serverUsed = "#$n" }
            }
            Write-Log "build #$n ended: outcome=$outcome$(if ($closed.Count) { '; marked loop:failed by the runner' })"
            if ($uncertain.Count -gt 0) {
                [void]$problems.Add("#${n}: $($uncertain -join '; '). DEPLOY STATE UNCERTAIN, NEEDS $($OwnerName.ToUpperInvariant()): the run stopped here (no further build, no proposals)")
                Write-Log "build #${n}: deploy state uncertain; stopping the run" 'ERROR'
                $stopRun = $true; break
            }
        }
    }
    if ($mode -eq 'FULL') { . $phaseA }
    # LOOP-LESSON lines of this run's build sessions -> a pull request on innovation/LESSONS.md (the owner merges it)
    if ($mode -eq 'FULL') { Invoke-LessonsPr }

    # ---- Phase B: one proposal session, only when a slot is free ---------------------------------
    if (-not $stopRun) {
        $qb = $queue; if ($built.Count -gt 0 -and -not $DryRun) { $qb = Get-LoopQueue }
        $builtLine = @($built | ForEach-Object { "#$($_.Issue) $($_.Outcome)" }) -join ', '
        $left = & $minutesLeft
        $why = ''
        $kind = 'propose'
        if ($built.Count -gt 0) { $budget = Get-PlanBudget }   # re-read: a build may have moved the verdict
        $fb = $null
        if ($script:FeedbackMode) {
            if ($built.Count -gt 0 -and -not $DryRun) {
                try { $co = @(Update-FeedbackCloseouts); if ($co.Count) { Write-Log "feedback close-out: $($co -join ', ')" } } catch { Write-Log "feedback close-out: $_" 'WARN' }
                $script:FbPending = @(Get-PendingFeedbackBatches)
                foreach ($n in @($script:FbRefusedNotes)) { [void]$needsVeNotes.Add($n); [void]$runNotes.Add("Phase B: $n (refused, no session)") }
            }
            # the oldest batch that fits now: feedback needs one slot per target app; an app proposal needs one slot and
            # no other plan with parts (loop:spec) awaiting review (gate-rules.ps1 MayOpenSpec), so it waits alone
            $waitWhy = @()
            foreach ($cand in @($script:FbPending)) {
                $need = [int]$cand.SlotsNeeded; if ($need -lt 1) { $need = [math]::Max(1, @($cand.Apps).Count) }
                if ($null -ne $qb -and [int]$qb.slots.free -lt $need) { $waitWhy += "batch $($cand.BatchId) needs $need plan slot(s), $($qb.slots.free) free (cap $($qb.slots.cap))"; continue }
                if ("$($cand.Kind)" -eq 'app-proposal' -and $null -ne $qb -and -not $qb.slots.mayOpenSpec) { $waitWhy += "app proposal $($cand.BatchId) waits: another new-app plan still awaits review"; continue }
                $fb = $cand; break
            }
            if (-not @($script:FbPending).Count) { $why = 'no feedback batch waiting for a plan' }
            elseif (-not $fb) { $why = "$($waitWhy -join '; '); it waits" }
            $script:FbPlanKind = $(if ($fb) { "$($fb.Kind)" } else { '' })
        }
        if ($kind -eq 'propose' -and -not $why) {
            if ($null -ne $qb -and [int]$qb.slots.newThisRun -le 0) { $why = "no free proposal slot ($(@($qb.slots.awaitingReview).Count) awaiting review, cap $($qb.slots.cap))" }
            elseif ($left -lt [double]$Cfg.propose.minMinutes) { $why = "$([int]$left) min left before the deadline (a proposal session needs $($Cfg.propose.minMinutes))" }
        }
        if (-not $why) {
            $pm = Get-SessionModel -Kind $kind -Config $Cfg -Override $Model
            if (-not (Test-BudgetAllowsModel -Verdict $budget.Verdict -Model $pm)) { $why = "$($budget.Reason) does not allow a $kind session on $pm" }
        }
        if ($why) {
            Write-Log "Phase B: no proposal session: $why"; [void]$runNotes.Add("Phase B: no proposal session ($why)")
        } else {
            $c = $Cfg['propose']
            $sm = Get-SessionModel -Kind 'propose' -Config $Cfg -Override $Model
            $minutes = [int][math]::Floor([math]::Min([double]$c.timeoutMinutes, $left))
            if ($built.Count -gt 0 -and -not $DryRun) { $cloneLines = @(Reset-Clones); if ($script:ServerEnabled) { try { $liveHead = Get-LiveHead } catch { } } }
            $fbLines = @(); $planDir = ''
            if ($fb) {
                $planDir = Join-Path $script:LoopHome "work\plans\$($fb.BatchId)"
                if (Test-Path -LiteralPath $planDir) { Remove-Item -LiteralPath $planDir -Recurse -Force }
                New-Item -ItemType Directory -Path $planDir -Force | Out-Null
                $copy = $(if ($DryRun) { Get-FbCopyDir $fb.BatchId } else { Copy-FeedbackBatch -Pending $fb })
                if (-not $DryRun) { Set-FeedbackStatus -BatchId $fb.BatchId -State 'picked-up'; $script:FbInFlight = $fb.BatchId }
                $openPlans = @(); try { $openPlans = @(Get-OpenCommonsPlans) } catch { Write-Log "open plans: $_" 'WARN' }
                $fb | Add-Member -NotePropertyName OpenPlans -NotePropertyValue $openPlans -Force
                $opl = @($openPlans | ForEach-Object { '#{0} [{1}] component={2}: {3}' -f $_.Number, ($_.Apps -join ','), $(if ($_.Component) { $_.Component } else { '?' }), $_.Title })
                if ("$($fb.Kind)" -eq 'app-proposal') {
                    # PROJECT (commons): an app proposal (feedback.ps1 App proposals): one plan, a new app id
                    $existing = @(); try { $existing = @(Get-ExistingAppIds) } catch { Write-Log "existing apps: $_" 'WARN' }
                    $fb | Add-Member -NotePropertyName ExistingApps -NotePropertyValue $existing -Force
                    $fbLines = @("- BATCH: $($fb.BatchId)   (an APP PROPOSAL: visibility $($fb.Proposal.visibility); $(@($fb.Batch.items).Count) sketch(es))",
                        "- BATCH_DIR: $copy   (items.md with the idea + sketches; PRIVATE, read-only for you)",
                        "- PLAN_DIR: $planDir   (write ONE file, proposal.json, LOOP.md section 5 'App proposals')",
                        "- SUGGESTED_APP_ID: $(ConvertTo-AppSlug -Name "$($fb.Proposal.name)" -BatchId $fb.BatchId)",
                        "- EXISTING_APPS (taken ids, never reuse): $(@($existing + @($openPlans | ForEach-Object { $_.Apps }) | Where-Object { $_ } | Sort-Object -Unique) -join ', ')",
                        "- PART_CAP: at most $([int](Get-Cfg 'feedback.proposal.maxParts' 6)) parts, each Size S or M$(if ("$($fb.Proposal.visibility)" -eq 'public') { '; the runner adds the last part, Make public' })")
                } else {
                    $fbLines = @("- BATCH: $($fb.BatchId)   (target apps: $($fb.Apps -join ', '); $(@($fb.Batch.items).Count) item(s))",
                        "- BATCH_DIR: $copy   (items.md + screenshots; PRIVATE, read-only for you)",
                        "- PLAN_DIR: $planDir   (write one <app>.json per plan here, LOOP.md section 5)",
                        "- OPEN_PLANS (open loop:commons plans of earlier batches; check overlap and dependencies, LOOP.md section 5 step 6): $(if ($opl.Count) { $opl -join '; ' } else { 'none' })")
                }
            }
            $pp = New-SessionPrompt -Kind 'propose' -SessionModel $sm -Turns ([int]$c.maxTurns) -SessionDeadline ((Get-Date).AddMinutes($minutes)) -Q $qb -CloneLines $cloneLines -LiveHead $liveHead -BuiltLine $builtLine -ExtraLines $fbLines
            if ($DryRun) {
                Write-Log "DRY RUN plan: propose session model=$sm maxTurns=$($c.maxTurns) timeout=${minutes}m slots newThisRun=$($qb.slots.newThisRun) slicesToOpen=$(@($qb.slicesToOpen).Count) prompt=$pp"
            } else {
                [void]$sessions.Add((Invoke-Session -Kind $kind -SessionModel $sm -Turns ([int]$c.maxTurns) -Minutes $minutes -PromptPath $pp))
                $proposeRan = ($kind -eq 'propose')
                if ($fb) {
                    # the runner, not the session, publishes: every plan must pass Test-PlanPrivacy and cover the batch.
                    # A plan the checks refuse gets ONE repair session in this run (the exact problems fed back); if it
                    # still fails, the batch is marked failed (needs-ve) and the run is FAILED: never a silent picked-up.
                    $repairTried = $false; $planned = $false; $failWhy = ''
                    while (-not $planned) {
                        $probs = @(); $pubErr = ''
                        try {
                          if ("$($fb.Kind)" -eq 'app-proposal') {
                            # one new-app plan (loop:spec); its parts are opened as issues only after Ve approves it
                            $bc = $Cfg['build']
                            $caps = @{ Verdict = "$($budget.Verdict)"; Model = "$($bc['model'])"; SmallModel = "$($bc['smallModel'])"; Turns = $bc['maxTurns']; Minutes = $bc['timeoutMinutes']
                                SmallTurns = $bc['sizeSmallMaxTurns']; SmallUsd = $bc['sizeSmallMaxBudgetUsd'] }
                            $taken = @(@($fb.OpenPlans) | ForEach-Object { $_.Apps } | Where-Object { $_ })
                            $res = Get-AppProposalPlan -Pending $fb -PlanDir $planDir -ExistingApps @($fb.ExistingApps) -TakenApps $taken -Caps $caps
                            $probs = @($res.Problems | Where-Object { $_ })
                            if (-not $probs.Count) {
                                $q3 = Get-LoopQueue; $free = 0; $mayOpen = $false; if ($q3) { $free = [int]$q3.slots.free; $mayOpen = [bool]$q3.slots.mayOpenSpec }
                                $refs = @(Publish-AppProposalPlan -Pending $fb -Result $res -FreeSlots $free -MayOpenSpec $mayOpen -WorkDir (Join-Path $script:LoopHome 'work'))
                                Complete-FeedbackPlanning -Pending $fb -Refs $refs; $planned = $true
                                [void]$runNotes.Add("Phase B: app proposal $($fb.BatchId) planned as a new-app plan: $($refs -join ', ') (waits for $OwnerName's approval)")
                            }
                          } else {
                            $res = Get-FeedbackPlans -Pending $fb -PlanDir $planDir -Shingles (Get-NoteShingles) -OpenPlans @($fb.OpenPlans)
                            $probs = @($res.Problems | Where-Object { $_ })
                            if (-not $probs.Count -and @($res.Plans).Count -eq 0 -and @($res.NotPlannedItems).Count -gt 0) {
                                # every item is outside the Commons loop (or manual): no issue, the batch needs Ve; a normal outcome
                                $nv = Complete-FeedbackNeedsVe -Pending $fb -Apps @($res.NotPlannedApps) -Items @($res.NotPlannedItems).Count; $planned = $true
                                Write-Log "feedback $($fb.BatchId): $nv; no issue opened"
                                [void]$needsVeNotes.Add("feedback batch $($fb.BatchId): $nv")
                                [void]$runNotes.Add("Phase B: feedback batch $($fb.BatchId): $nv (no issue opened)")
                                $ls = $sessions[$sessions.Count - 1]
                                if ($ls.Kind -eq 'propose' -and $ls.EndClass -eq 'session-ended' -and $ls.Status -eq 'FAILED') {
                                    Write-Log "session propose: result FAILED ($($ls.Reason)) counted as OK: the runner accepted the batch as needing Ve"
                                    $ls.Status = 'OK'; $ls.Reason = $nv
                                }
                            } elseif (-not $probs.Count) {
                                $q3 = Get-LoopQueue; $free = 0; if ($q3) { $free = [int]$q3.slots.free }
                                $refs = @(Publish-FeedbackPlans -Pending $fb -Result $res -FreeSlots $free -WorkDir (Join-Path $script:LoopHome 'work'))
                                Complete-FeedbackPlanning -Pending $fb -Refs $refs; $planned = $true
                                [void]$runNotes.Add("Phase B: feedback batch $($fb.BatchId) planned: $($refs -join ', ')")
                            }
                          }
                        } catch { $pubErr = "$_"; Write-Log "feedback $($fb.BatchId): $pubErr" 'ERROR' }
                        $left2 = & $minutesLeft
                        $dec = Get-PlanRetryDecision -Problems $probs -PublishError $pubErr -Planned $planned -RepairTried $repairTried -MinutesLeft $left2
                        if ($dec.Action -eq 'done') { $script:FbInFlight = ''; break }
                        if ($dec.Action -eq 'fail') { $failWhy = $dec.Why; break }
                        Write-Log "feedback $($fb.BatchId): plan check refused: $($dec.Why)" 'WARN'
                        $repairTried = $true
                        Write-Log "feedback $($fb.BatchId): one repair session with the $($probs.Count) problem(s)"
                        $rm = [int][math]::Floor([math]::Min([math]::Min([double]$c.timeoutMinutes, 20), $left2))
                        $rp = New-SessionPrompt -Kind 'propose' -SessionModel $sm -Turns ([math]::Min([int]$c.maxTurns, 40)) -SessionDeadline ((Get-Date).AddMinutes($rm)) -Q $qb -CloneLines $cloneLines -LiveHead $liveHead -BuiltLine $builtLine -ExtraLines (@($fbLines) + @(Format-PlanRepairLines -Problems $probs -Pending $fb)) -Suffix 'repair'
                        [void]$sessions.Add((Invoke-Session -Kind 'propose' -SessionModel $sm -Turns ([math]::Min([int]$c.maxTurns, 40)) -Minutes $rm -PromptPath $rp -Suffix 'repair'))
                    }
                    if (-not $planned) {
                        $short = "$failWhy"
                        $fnote = ''
                        try { $fnote = Set-FeedbackFailed -BatchId $fb.BatchId -Why $short; $script:FbInFlight = '' } catch { Write-Log "feedback $($fb.BatchId): could not mark failed: $_" 'ERROR' }
                        [void]$problems.Add("feedback batch $($fb.BatchId) not planned: $short")
                        [void]$needsVeNotes.Add("feedback batch $($fb.BatchId): $(if ($fnote) { $fnote } else { 'planning failed' }) (retry: innovation\retry-feedback.ps1 -BatchId $($fb.BatchId) -Start)")
                        [void]$runNotes.Add("Phase B: feedback batch $($fb.BatchId) NOT planned, marked failed: $short")
                    }
                }
            }
        }
    }

    # ---- Phase A again: slices the proposal session just opened that are auto-approved via their spec ----
    if ($mode -eq 'FULL' -and -not $stopRun -and -not $DryRun -and $proposeRan) {
        $q2 = Get-LoopQueue
        $tried = @($built | ForEach-Object { [int]$_.Issue })
        $fresh = @(@($q2.buildable) | Where-Object { $null -ne $_ -and $tried -notcontains [int]$_ -and (Get-QueueApproval $q2 ([int]$_)) -ne 'label' })
        if ($null -ne $q2 -and $fresh.Count -gt 0) {
            Write-Log "Phase A (after Phase B): auto-approved slice(s) now buildable: $(@($fresh | ForEach-Object { "#$_" }) -join ' ')"
            $queue = $q2; $cloneLines = @(Reset-Clones); if ($script:ServerEnabled) { try { $liveHead = Get-LiveHead } catch { } }
            $budget = Get-PlanBudget
            . $phaseA
        }
    }

    if ($DryRun) {
        Write-Log "DRY RUN: $(@($built).Count) build session(s) and $(if (@($runNotes | Where-Object { $_ -like 'Phase B: no*' }).Count) { 'no' } else { 'one' }) proposal session planned; stopping before invoking claude"
        $exitCode = 0
        return
    }

    # ---- the run's result and summary ------------------------------------------------------------
    $res = Get-RunResult -Sessions @($sessions) -Problems @($problems)
    $sum = New-Object System.Collections.ArrayList
    [void]$sum.Add("Run $RunId ($mode): $($sessions.Count) session(s), one per job.")
    foreach ($s in $sessions) {
        $nm = $s.Kind; if ($s.Issue) { $nm += " #$($s.Issue)" }
        $c = 'n/a'; if ($null -ne $s.Cost) { $c = '$' + ([double]$s.Cost).ToString('0.00', [Globalization.CultureInfo]::InvariantCulture) }
        [void]$sum.Add("- $nm ($($s.Model), $($s.Turns) turns, $c, ended: $($s.EndClass)): LOOP-RESULT $($s.Status) $($s.Reason)".TrimEnd())
    }
    foreach ($b in $built) {
        $ap = ''; if ($approvalOf.ContainsKey([int]$b.Issue) -and $approvalOf[[int]$b.Issue] -ne 'label') { $ap = " (approval: $($approvalOf[[int]$b.Issue]))" }
        [void]$sum.Add("- build #$($b.Issue): $($b.Outcome)$ap")
    }
    foreach ($r in $runNotes) { [void]$sum.Add("- $r") }
    foreach ($p in $problems) { [void]$sum.Add("- RUNNER: $p") }
    foreach ($s in $sessions) {
        $nm = $s.Kind; if ($s.Issue) { $nm += " #$($s.Issue)" }
        [void]$sum.Add(''); [void]$sum.Add("=== $nm session summary ===")
        $txt = ($s.Summary -replace '(?m)^\s*LOOP-RESULT:.*$', '').Trim(); if (-not $txt) { $txt = '(none)' }
        [void]$sum.Add($txt)
    }
    $finalQueue = Get-LoopQueue
    $waitLine = Format-WaitingOnOwner -Waiting @($finalQueue.waitingOnOwner) -Who $OwnerName
    [void]$sum.Add(''); if ($waitLine) { [void]$sum.Add($waitLine) } else { [void]$sum.Add("Failed, waiting on ${OwnerName}: none") }
    foreach ($n in $needsVeNotes) { [void]$sum.Add("Needs ${OwnerName}: $n") }
    [void]$sum.Add($res.Line)
    [IO.File]::WriteAllText((Join-Path $script:LoopHome "logs\run-$RunId.summary.txt"), ($sum -join "`r`n"), $utf8)
    $tc = [double]0; $tt = 0; foreach ($s in $sessions) { if ($null -ne $s.Cost) { $tc += [double]$s.Cost }; $tt += [int]$s.Turns }
    # never a second `cost=` key: tooling sums cost= over the per-session result lines
    Write-Log ("run total: sessions={0} turns={1} usd={2}" -f $sessions.Count, $tt, $tc.ToString('0.00', [Globalization.CultureInfo]::InvariantCulture))
    $rd = [ordered]@{ runId = $RunId; mode = $mode; status = $res.Status; claudeStarted = ($sessions.Count -gt 0); waitingOnOwner = $waitLine
        sessions = @($sessions | ForEach-Object { [ordered]@{ kind = $_.Kind; issue = $_.Issue; model = $_.Model; endClass = $_.EndClass; status = $_.Status; turns = $_.Turns; cost = $_.Cost } })
        totals = [ordered]@{ Turns = $tt; Cost = $tc }; needsVe = @($needsVeNotes) }
    [IO.File]::WriteAllText((Join-Path $script:LoopHome "logs\run-$RunId.rundata.json"), ($rd | ConvertTo-Json -Depth 5), $utf8)
    Write-Log $res.Line
    $allOk = (@($sessions | Where-Object { -not $_.Ok }).Count -eq 0)
    if ($allOk -and $res.Status -in @('OK', 'NOTHING-TO-DO')) { $exitCode = 0 } else { $exitCode = 1 }
} catch {
    Write-Log "run failed: $_" 'ERROR'
    $exitCode = 1
} finally {
    # PROJECT (commons): a feedback batch this run set to picked-up and never resolved (the run threw mid-planning)
    if ($script:FeedbackMode -and $script:FbInFlight -and -not $DryRun) {
        try { $null = Set-FeedbackFailed -BatchId $script:FbInFlight -Why 'the run stopped while planning it' } catch { Write-Log "feedback $($script:FbInFlight): could not mark failed: $_" 'WARN' }
    }
    # spec checklists: every run (also NOTHING-TO-DO), so a slice deployed or closed by hand is ticked off
    try {
        $sq = $finalQueue; if (-not $sq) { $sq = $queue }
        if ($sq -and @($sq.specs).Count -gt 0) {
            $upd = @(Publish-SpecProgress -Specs @($sq.specs) -NoPost:$DryRun)
            if ($upd.Count -gt 0) { Write-Log "spec progress: $(if ($DryRun) { 'would update (dry run, written to state\spec only)' } else { 'updated' }) #$($upd -join ', #')" }
        }
    } catch { Write-Log "spec progress skipped: $_" 'WARN' }
    Remove-Item -LiteralPath $lockPath -Force -ErrorAction SilentlyContinue
    Get-ChildItem (Join-Path $script:LoopHome 'logs') -File | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-60) } |
        Remove-Item -Force -ErrorAction SilentlyContinue
    Write-Log "exit $exitCode"
}
exit $exitCode
