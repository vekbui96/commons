<#
.SYNOPSIS
  PROJECT (commons): plan a Live feedback batch again after the loop marked it failed (or a run left it picked-up).
  Clears the batch's status file and its try counter so the next run picks it up as new; -Start also starts the
  loop's task (the approval watcher starts a run only once per batch, so a retry needs this).

  powershell -ExecutionPolicy Bypass -File innovation\retry-feedback.ps1 -BatchId fbb_0123456789abcdef [-Start] [-DryRun]

  Refuses while a loop run holds the lock, and for a batch that is planned, done or rejected (those have a result).
  Runs as Ve or an interactive agent (not elevated). PowerShell 5.1, ASCII.
#>
param(
    [Parameter(Mandatory = $true)][string]$BatchId,
    [switch]$Start,
    [switch]$DryRun,
    [string]$SpoolRoot = ''   # tests only (test-feedback.ps1): a fake spool instead of loop.config.json feedback.spoolRoot
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\lib.ps1"
. "$PSScriptRoot\feedback.ps1"
if ($SpoolRoot) { $script:FbRoot = $SpoolRoot }

if ($BatchId -notmatch $script:FbBatchRx) { throw "bad batch id '$BatchId'" }
$dir = Join-Path (Get-FbDir outbox) $BatchId
if (-not (Test-Path -LiteralPath $dir -PathType Container)) { throw "no outbox folder for $BatchId (only a batch still in outbox\ can be planned again)" }
$v = Test-FeedbackBatch -Dir $dir
if (-not $v.Ok) { throw "$BatchId does not validate: $($v.Why)" }
$lock = Join-Path $script:LoopHome 'lock\run.lock'
if (Test-Path -LiteralPath $lock) {
    # held = its pid is a live powershell (run-loop.ps1 clears a dead run's lock itself)
    $l = @(Get-Content -LiteralPath $lock -ErrorAction SilentlyContinue); $lockPid = 0
    if ($l.Count -ge 1) { [void][int]::TryParse("$($l[0])", [ref]$lockPid) }
    $p = $null; if ($lockPid -gt 0) { $p = Get-Process -Id $lockPid -ErrorAction SilentlyContinue }
    if ($lockPid -le 0 -or ($p -and $p.ProcessName -match 'powershell')) { throw "a loop run holds $lock; wait for it to end" }
}
$st = Get-FeedbackStatus -BatchId $BatchId
$state = $(if ($st) { "$($st.state)" } else { 'none' })
if (@('failed', 'picked-up', 'none') -notcontains $state) { throw "$BatchId is ${state}: nothing to retry" }

$statusFile = Join-Path (Get-FbDir status) "$BatchId.json"
$rec = Read-State "feedback-$BatchId"; $tries = 0; if ($rec) { $tries = [int]$rec.attempts }
Write-Host "$BatchId : status $state, $tries earlier tr$(if ($tries -eq 1) { 'y' } else { 'ies' })$(if ($st -and $st.note) { ", note: $($st.note)" })"
if ($DryRun) { Write-Host ('DRY RUN: would remove the status file and reset the try counter' + $(if ($Start) { ', then start the loop task' } else { '' })); exit 0 }

if (Test-Path -LiteralPath $statusFile) { Remove-Item -LiteralPath $statusFile -Force }
Save-State "feedback-$BatchId" @{ batchId = $BatchId; attempts = 0; resetUtc = [DateTime]::UtcNow.ToString('o') }
Write-Host "reset: no status file, 0 tries (the Ops Feedback view shows it as Sent)"
if ($Start) {
    $task = "innovation-loop-$($script:Project)"
    Start-ScheduledTask -TaskName $task
    Write-Host "started $task"
} else {
    Write-Host "next: Start-ScheduledTask -TaskName innovation-loop-$($script:Project)   (or re-run with -Start)"
}
