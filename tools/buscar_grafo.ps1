<#
.SYNOPSIS
  Consulta rapida (bajo consumo de tokens) sobre docs/CODEBASE_GRAPH.json.
.EXAMPLE
  .\tools\buscar_grafo.ps1 aprobarTicketJefe
  .\tools\buscar_grafo.ps1 Liquidacion_Puntos -Tipo sheet
  .\tools\buscar_grafo.ps1 auditoria -Tipo store
#>
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [string]$Patron,
  [ValidateSet('all', 'fn', 'rpc', 'sheet', 'store')]
  [string]$Tipo = 'all',
  [int]$Limite = 15
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$jsonPath = Join-Path $root 'docs\CODEBASE_GRAPH.json'
if (-not (Test-Path $jsonPath)) {
  Write-Error "No existe docs/CODEBASE_GRAPH.json. Ejecuta primero .\tools\generar_grafo.ps1"
  exit 1
}

$g = Get-Content -Path $jsonPath -Raw -Encoding UTF8 | ConvertFrom-Json

if ($Tipo -eq 'all' -or $Tipo -eq 'fn') {
  $fns = @($g.functions | Where-Object { $_.name -match $Patron } | Select-Object -First $Limite)
  if ($fns.Count -gt 0) {
    Write-Output "=== FUNCIONES ($($fns.Count)) ==="
    foreach ($f in $fns) {
      $rng = if ($f.endLine) { "$($f.line)-$($f.endLine)" } else { "$($f.line)" }
      $meta = @()
      if ($f.public) { $meta += 'API_PUBLICA' }
      if ($f.lock) { $meta += 'conLock' }
      if ($f.roles -and $f.roles.Count -gt 0) { $meta += ('roles=' + ($f.roles -join ',')) }
      if ($f.reads -and $f.reads.Count -gt 0) { $meta += ('R:' + ($f.reads -join ',')) }
      if ($f.writes -and $f.writes.Count -gt 0) { $meta += ('W:' + ($f.writes -join ',')) }
      $extra = if ($meta.Count -gt 0) { ' [' + ($meta -join ' | ') + ']' } else { '' }
      Write-Output "  $($f.file):$rng  $($f.name)$extra"
    }
  }
}

if ($Tipo -eq 'all' -or $Tipo -eq 'rpc') {
  $rpcs = @($g.rpcEdges | Where-Object { $_.endpoint -match $Patron -or $_.fromFile -match $Patron -or $_.toFile -match $Patron } | Select-Object -First $Limite)
  if ($rpcs.Count -gt 0) {
    Write-Output "=== RPC FRONTEND -> BACKEND ($($rpcs.Count)) ==="
    foreach ($r in $rpcs) {
      Write-Output "  $($r.fromFile):$($r.line) -> $($r.endpoint) ($($r.toFile), pub=$($r.inPublic))"
    }
  }
}

if ($Tipo -eq 'all' -or $Tipo -eq 'sheet') {
  $shs = @($g.sheetEdges | Where-Object { $_.sheet -match $Patron -or $_.from -match $Patron } | Select-Object -First $Limite)
  if ($shs.Count -gt 0) {
    Write-Output "=== HOJAS SHEETS ($($shs.Count)) ==="
    foreach ($s in $shs) {
      Write-Output "  $($s.file)::$($s.from) [$($s.mode)] -> $($s.sheet)"
    }
  }
}

if ($Tipo -eq 'all' -or $Tipo -eq 'store') {
  $sts = @($g.storeEdges | Where-Object { $_.domain -match $Patron -or $_.file -match $Patron } | Select-Object -First $Limite)
  if ($sts.Count -gt 0) {
    Write-Output "=== TELEOPS_STORE SWR ($($sts.Count)) ==="
    foreach ($st in $sts) {
      Write-Output "  $($st.file):$($st.line) $($st.op)('$($st.domain)')"
    }
  }
}
