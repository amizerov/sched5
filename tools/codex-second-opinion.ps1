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
try {
    $runDir = Join-Path ([IO.Path]::GetTempPath()) ('codex-second-opinion-' + [Guid]::NewGuid().ToString('N'))
    $null = [IO.Directory]::CreateDirectory($runDir)
    $answerPath = Join-Path $runDir 'last-message.txt'
    $result.StdErrPath = Join-Path $runDir 'stderr.log'
    $stderr = [IO.File]::Open($result.StdErrPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::Read)

    $startInfo = [Diagnostics.ProcessStartInfo]::new()
    $startInfo.FileName = (Get-Command codex.exe -CommandType Application).Source
    $startInfo.WorkingDirectory = Split-Path -Parent $PSScriptRoot
    $startInfo.Arguments = 'exec --model gpt-6.2-sol --sandbox read-only --ephemeral --json ' +
        '--disable hooks --disable plugins --disable multi_agent --disable multi_agent_v2 ' +
        '-c mcp_servers={} -c web_search=disabled --output-last-message "' + $answerPath + '" -'
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true
    $startInfo.RedirectStandardInput = $true
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $startInfo.EnvironmentVariables['CODEX_SECOND_OPINION'] = '1'

    $process = [Diagnostics.Process]::Start($startInfo)
    $stdoutTask = $process.StandardOutput.BaseStream.CopyToAsync([IO.Stream]::Null)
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
    $null = $stdoutTask.GetAwaiter().GetResult()
    $null = $stderrTask.GetAwaiter().GetResult()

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
    if ($process) { $process.Dispose() }
    if ($stderr) { $stderr.Dispose() }
}

$result
exit $result.ExitCode
