# Apply on the production host to its existing scheduled tasks.
$ErrorActionPreference = 'Stop'
if ($env:COMPUTERNAME -ne 'HP-PRODESK') { throw 'Run this on HP-ProDesk.' }

$web = Get-ScheduledTask -TaskPath '\' -TaskName 'Carls3D Web'
$retry = Get-ScheduledTask -TaskPath '\' -TaskName 'Carls3D Email Retry'
if ($web.Settings.MultipleInstances -ne 'IgnoreNew') {
    throw 'The web task must allow only one running instance.'
}
foreach ($task in $web, $retry) {
    if ($task.Principal.LogonType -notin 'Interactive', 'S4U') {
        throw "Unexpected logon type for $($task.TaskName)."
    }
}

$boot = @($web.Triggers | Where-Object { $_.CimClass.CimClassName -eq 'MSFT_TaskBootTrigger' -and $_.Enabled })
$startWeb = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\schtasks.exe" -Argument '/Run /TN "\Carls3D Web"'
$existingActions = @($retry.Actions | Where-Object {
    $_.Execute -ne $startWeb.Execute -or $_.Arguments -ne $startWeb.Arguments
})
if (!$existingActions.Count) { throw 'The existing email retry action is missing.' }
$first = $retry.Actions[0]
$updateWeb = $web.Principal.LogonType -ne 'S4U' -or !$boot.Count
$updateRetry = $retry.Principal.LogonType -ne 'S4U' -or $first.Execute -ne $startWeb.Execute -or
    $first.Arguments -ne $startWeb.Arguments -or $retry.Actions.Count -ne ($existingActions.Count + 1)
if (!$updateWeb -and !$updateRetry) {
    Write-Output 'Web recovery is already configured.'
    return
}

$backupRoot = 'C:\3dproxy\carls3d-deploy-backups'
$backup = New-Item -ItemType Directory -Path (Join-Path $backupRoot ('web-tasks-' + [guid]::NewGuid().ToString('N')))
foreach ($task in $web, $retry) {
    Export-ScheduledTask -TaskName $task.TaskName -TaskPath $task.TaskPath |
        Set-Content -LiteralPath (Join-Path $backup.FullName ($task.TaskName + '.xml')) -Encoding Unicode
}
Write-Output "Original task definitions saved to $($backup.FullName)"

function Get-BackgroundPrincipal($Task) {
    $principal = $Task.Principal
    New-ScheduledTaskPrincipal -Id $principal.Id -UserId $principal.UserId -RunLevel $principal.RunLevel -LogonType S4U
}

$changed = @()
try {
    if ($updateWeb) {
        $triggers = @($web.Triggers)
        if (!$boot.Count) { $triggers += New-ScheduledTaskTrigger -AtStartup }
        Set-ScheduledTask -TaskPath $web.TaskPath -TaskName $web.TaskName -Principal (Get-BackgroundPrincipal $web) -Trigger $triggers | Out-Null
        $changed += $web
    }
    if ($updateRetry) {
        # Deployments already suspend this minute task before taking the web server offline.
        $actions = @($startWeb) + $existingActions
        Set-ScheduledTask -TaskPath $retry.TaskPath -TaskName $retry.TaskName -Principal (Get-BackgroundPrincipal $retry) -Action $actions | Out-Null
        $changed += $retry
        $installed = (Get-ScheduledTask -TaskPath $retry.TaskPath -TaskName $retry.TaskName).Actions
        if ($installed.Count -ne $actions.Count) { throw 'Task Scheduler did not retain all retry actions.' }
        for ($index = 0; $index -lt $actions.Count; $index++) {
            foreach ($property in 'Execute', 'Arguments', 'WorkingDirectory') {
                if ($installed[$index].$property -ne $actions[$index].$property) {
                    throw "Task Scheduler changed $property on retry action $index."
                }
            }
        }
    }
} catch {
    foreach ($task in $changed) {
        $xml = Get-Content -Raw -LiteralPath (Join-Path $backup.FullName ($task.TaskName + '.xml'))
        Register-ScheduledTask -TaskName $task.TaskName -TaskPath $task.TaskPath -Xml $xml -Force | Out-Null
    }
    throw
}
