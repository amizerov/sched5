#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateSet('review', 'consult')]
    [string]$Mode,

    [Parameter(Mandatory)]
    [ValidateNotNullOrEmpty()]
    [string]$Task
)

$ErrorActionPreference = 'Stop'
$result = [pscustomobject]@{
    Mode = $Mode
    ExitCode = 1
    CliExitCode = $null
    CliPath = $null
    CliArguments = $null
    ProcessId = $null
    SessionId = $null
    DurationSeconds = $null
    Answer = $null
    StdErrPath = $null
    Error = $null
}

if ($null -ne [Environment]::GetEnvironmentVariable('CODEX_SECOND_OPINION')) {
    $result.Error = 'Nested Codex second-opinion calls are prohibited (CODEX_SECOND_OPINION is set).'
    $result
    exit $result.ExitCode
}

$assignment = if ($Mode -eq 'review') {
    'Independently review the current changes in scope. Report actionable findings with file and line, impact, and an example that triggers the issue. State whether you found any issues.'
} else {
    'Analyze the specific question. Explain your reasoning, cite the relevant code, and propose the smallest applicable correction or diagnostic.'
}
$prompt = @"
You are an independent Codex CLI assistant for this project. Read and follow AGENTS.md.
You have no access to the primary conversation. Use the context below.
Analyze only. Read relevant project files and Git diffs. Do not write files, edit the project,
access the database, use external systems, request escalation, or call other assistants.
$assignment

Task context and criteria:
$Task
"@

$utf8 = [Text.UTF8Encoding]::new($false)
$process = $null
$stderr = $null
$timer = [Diagnostics.Stopwatch]::StartNew()
try {
    $runDir = Join-Path ([IO.Path]::GetTempPath()) ('codex-second-opinion-' + [Guid]::NewGuid().ToString('N'))
    $null = [IO.Directory]::CreateDirectory($runDir)
    $answerPath = Join-Path $runDir 'last-message.txt'
    $result.StdErrPath = Join-Path $runDir 'stderr.log'
    $stderr = [IO.File]::Open($result.StdErrPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::Read)

    $startInfo = [Diagnostics.ProcessStartInfo]::new()
    $result.CliPath = Get-Command codex.exe -CommandType Application |
        Select-Object -First 1 -ExpandProperty Source
    $startInfo.FileName = $result.CliPath
    $startInfo.WorkingDirectory = Split-Path -Parent $PSScriptRoot
    $startInfo.Arguments = 'exec --model gpt-6.2-sol --sandbox read-only --ephemeral --json ' +
        '--disable hooks --disable plugins --disable multi_agent --disable multi_agent_v2 ' +
        '-c mcp_servers={} -c web_search=disabled --output-last-message "' + $answerPath + '" -'
    $result.CliArguments = $startInfo.Arguments
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true
    $startInfo.RedirectStandardInput = $true
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $startInfo.EnvironmentVariables['CODEX_SECOND_OPINION'] = '1'

    $process = [Diagnostics.Process]::Start($startInfo)
    $result.ProcessId = $process.Id
    $stdoutTask = $process.StandardOutput.ReadToEndAsync()
    $stderrTask = $process.StandardError.BaseStream.CopyToAsync($stderr)
    $inputError = $null
    try {
        # Windows PowerShell 5.1 has no StandardInputEncoding on ProcessStartInfo.
        $bytes = $utf8.GetBytes($prompt)
        $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
    } catch {
        $inputError = $_.Exception.Message
    } finally {
        $process.StandardInput.BaseStream.Close()
    }

    $process.WaitForExit()
    $result.CliExitCode = $process.ExitCode
    $result.ExitCode = $process.ExitCode
    $stdout = $stdoutTask.GetAwaiter().GetResult()
    $null = $stderrTask.GetAwaiter().GetResult()

    foreach ($line in ($stdout -split '\r?\n')) {
        if ($line -notmatch '"type"\s*:\s*"thread\.started"') { continue }
        try {
            $event = ConvertFrom-Json -InputObject $line -ErrorAction Stop
            if ($event.type -eq 'thread.started' -and $event.thread_id) {
                $result.SessionId = $event.thread_id
                break
            }
        } catch {
            # Session metadata is optional. Preserve the CLI result if an event is malformed.
        }
    }

    if ($result.CliExitCode -ne 0) {
        throw "codex exec exited with code $($result.CliExitCode)."
    }
    if ($inputError) {
        throw "Failed to send the prompt to codex exec: $inputError"
    }
    if (-not [IO.File]::Exists($answerPath)) {
        throw 'codex exec did not produce a final message file.'
    }
    $answer = [IO.File]::ReadAllText($answerPath, $utf8)
    if ([string]::IsNullOrWhiteSpace($answer)) {
        throw 'codex exec returned an empty final message.'
    }
    $result.Answer = $answer
} catch {
    if ($result.ExitCode -eq 0) { $result.ExitCode = 1 }
    $result.Error = $_.Exception.Message
} finally {
    $result.DurationSeconds = [Math]::Round($timer.Elapsed.TotalSeconds, 3)
    if ($process) { $process.Dispose() }
    if ($stderr) { $stderr.Dispose() }
}

$result
exit $result.ExitCode
