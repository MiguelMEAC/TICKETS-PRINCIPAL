<#
  tools/antigravity.ps1  -  Wrapper headless del CEREBRO (Antigravity / agy.exe)
  ---------------------------------------------------------------------------
  Uso:
    powershell -NoProfile -ExecutionPolicy Bypass -File tools/antigravity.ps1 `
      -Prompt '<consulta>' -Model gemini-3.8-flash-high -Format json -Timeout 300s

  Salvaguardas implementadas (docs/AGENTS.md):
    L-3  Reversion de codificacion CP850 -> UTF8 si el JSON llega corrupto.
    L-4  Rechazo preventivo de prompts con comilla doble (rompe PowerShell 5.1).
    L-1  Se reporta status ERROR/TIMEOUT para permitir failover inmediato.

  El cerebro es SOLO LECTURA: nunca se invoca con --dangerously-skip-permissions.
#>
param(
    [Parameter(Mandatory = $true)][string]$Prompt,
    [string]$Model = 'gemini-3.8-flash-high',
    [ValidateSet('json', 'text')][string]$Format = 'json',
    [string]$Timeout = '300',
    [string]$WorkDir = '',
    [string]$Exe = 'C:\Users\Lenovo\.gemini\bin\agy.exe'
)

$ErrorActionPreference = 'Stop'

function Write-Result($obj) {
    $obj | ConvertTo-Json -Depth 8 -Compress
}

# --- L-4: el prompt no puede contener comillas dobles ---
if ($Prompt -and $Prompt.Contains('"')) {
    Write-Result ([ordered]@{
        status   = 'ERROR'
        error    = 'PROMPT_CONTAINS_DOUBLE_QUOTE'
        hint     = 'Reescribe el prompt sin comillas dobles (docs/AGENTS.md L-4).'
        model    = $Model
        response = ''
    })
    exit 2
}

if (-not (Test-Path -LiteralPath $Exe)) {
    Write-Result ([ordered]@{
        status   = 'ERROR'
        error    = 'EXECUTABLE_NOT_FOUND'
        hint     = $Exe
        model    = $Model
        response = ''
    })
    exit 3
}

# --- Normalizacion del timeout (300s / 300 / 0) ---
$secs = 300
if ($Timeout -match '^\s*(\d+)\s*s?\s*$') { $secs = [int]$Matches[1] }

$argList = @('--print', $Prompt)
if ($WorkDir) { $argList += @('--add-dir', $WorkDir) }
$argList += @('--model', $Model)
$argList += @('--output-format', $Format)
if ($secs -gt 0) { $argList += @('--print-timeout', ([string]$secs + 's')) }

$prevEnc = [Console]::OutputEncoding
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$exitCode = 0
$raw = ''
try {
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
    $raw = (& $Exe @argList 2>&1 | Out-String)
    $exitCode = $LASTEXITCODE
}
catch {
    $raw = [string]$_.Exception.Message
    $exitCode = 1
}
finally {
    $sw.Stop()
    [Console]::OutputEncoding = $prevEnc
}

# --- L-3: intento de parseo directo ---
$parsed = $null
$text = $raw
try {
    $parsed = $text | ConvertFrom-Json -ErrorAction Stop
}
catch {
    try {
        $bytes = [System.Text.Encoding]::GetEncoding(850).GetBytes($text)
        $fixed = (New-Object System.Text.UTF8Encoding($false)).GetString($bytes)
        $parsed = $fixed | ConvertFrom-Json -ErrorAction Stop
        $text = $fixed
    }
    catch {
        $parsed = $null
    }
}

$response = ''
$usage = $null
$numTurns = $null
if ($parsed) {
    foreach ($prop in @('result', 'response', 'text', 'output', 'message')) {
        if ($parsed.PSObject.Properties.Name -contains $prop -and $parsed.$prop) {
            $response = [string]$parsed.$prop
            break
        }
    }
    if ($parsed.PSObject.Properties.Name -contains 'usage') { $usage = $parsed.usage }
    if ($parsed.PSObject.Properties.Name -contains 'num_turns') { $numTurns = $parsed.num_turns }
}

$status = 'SUCCESS'
if ($exitCode -ne 0) { $status = 'ERROR' }
if ($secs -gt 0 -and $sw.Elapsed.TotalSeconds -ge $secs -and -not $response) { $status = 'TIMEOUT' }
if ($status -eq 'SUCCESS' -and -not $response) { $status = 'EMPTY_RESPONSE' }

Write-Result ([ordered]@{
    status     = $status
    model      = $Model
    format     = $Format
    elapsed_ms = [int]$sw.Elapsed.TotalMilliseconds
    exit_code  = $exitCode
    num_turns  = $numTurns
    usage      = $usage
    response   = $response
    raw        = if ($response) { $null } else { $text.Trim() }
})