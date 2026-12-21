<#
.SYNOPSIS
  Genera el grafo de conocimiento local de SistemaGestionTickets PRINCIPAL (.gs + .html).
  Produce:
    - docs/CODEBASE_GRAPH.json  (indice estructurado para consultas O(1) de agentes)
    - docs/GRAFO_PROYECTO.md    (mapa visual Mermaid + tabla de modulos, RPCs y hojas)
.NOTES
  Compatible con Windows PowerShell 5.1. Ignorado por .claspignore (0 impacto en GAS).
#>
param(
  [string]$RootDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$sw = [System.Diagnostics.Stopwatch]::StartNew()

$docsDir = Join-Path $RootDir 'docs'
if (-not (Test-Path $docsDir)) { New-Item -ItemType Directory -Path $docsDir -Force | Out-Null }

$gsFiles   = Get-ChildItem -Path $RootDir -Filter '*.gs'   -File | Sort-Object Name
$htmlFiles = Get-ChildItem -Path $RootDir -Filter '*.html' -File | Sort-Object Name

# 1. Extraer API_PUBLICA_ y HEADERS desde Core.gs
$apiPublica = New-Object System.Collections.Generic.HashSet[string]
$knownSheets = New-Object System.Collections.Generic.HashSet[string]
$corePath = Join-Path $RootDir 'Core.gs'
if (Test-Path $corePath) {
  $coreRaw = [System.IO.File]::ReadAllText($corePath, [System.Text.Encoding]::UTF8)
  if ($coreRaw -match 'const\s+API_PUBLICA_\s*=\s*new\s+Set\(\[([\s\S]*?)\]\)') {
    $mApi = [regex]::Matches($Matches[1], "'([A-Za-z0-9_]+)'")
    foreach ($m in $mApi) { [void]$apiPublica.Add($m.Groups[1].Value) }
  }
  if ($coreRaw -match 'const\s+HEADERS\s*=\s*\{([\s\S]*?)\n\};') {
    $mHdr = [regex]::Matches($Matches[1], "(?m)^\s*['""]?([A-Za-z0-9_]+)['""]?\s*:\s*\[")
    foreach ($m in $mHdr) { [void]$knownSheets.Add($m.Groups[1].Value) }
  }
}

$filesMeta   = @()
$functions   = @()
$rpcEdges    = @()
$sheetEdges  = @()
$storeEdges  = @()
$includeEdges = @()
$fnToFile    = @{}

# Helper para extraer funciones y bloques en .gs
foreach ($f in $gsFiles) {
  $lines = [System.IO.File]::ReadAllLines($f.FullName, [System.Text.Encoding]::UTF8)
  $filesMeta += [ordered]@{
    file  = $f.Name
    layer = 'backend-gas'
    lines = $lines.Count
    kb    = [math]::Round($f.Length / 1024.0, 1)
  }

  $fnStarts = @()
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^\s*(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(([^)]*)\)') {
      $fnStarts += [ordered]@{
        name   = $Matches[1]
        params = $Matches[2].Trim()
        line   = $i + 1
      }
    }
  }

  for ($idx = 0; $idx -lt $fnStarts.Count; $idx++) {
    $cur = $fnStarts[$idx]
    $endLine = if ($idx + 1 -lt $fnStarts.Count) { $fnStarts[$idx + 1].line - 1 } else { $lines.Count }
    $body = ($lines[($cur.line - 1)..($endLine - 1)]) -join "`n"

    $isPublic = $apiPublica.Contains($cur.name)
    $fnToFile[$cur.name] = $f.Name

    # Roles en permitir_(...)
    $roles = New-Object System.Collections.Generic.HashSet[string]
    $mPerm = [regex]::Matches($body, "permitir_\(\s*\[([^\]]+)\]")
    foreach ($mp in $mPerm) {
      foreach ($mr in [regex]::Matches($mp.Groups[1].Value, "'([A-Z_]+)'")) {
        [void]$roles.Add($mr.Groups[1].Value)
      }
    }
    if ($body -match 'permitir_\(\s*ROLES_FLOTA_\s*\)') {
      foreach ($rf in @('ADMIN','SOPORTE','JEFE_SOPORTE','PROGRAMACION')) { [void]$roles.Add($rf) }
    }

    $usesLock = ($body -match '\bconLock_\(')

    # Hojas tocadas (lectura / escritura)
    $reads = New-Object System.Collections.Generic.HashSet[string]
    $writes = New-Object System.Collections.Generic.HashSet[string]
    foreach ($mr in [regex]::Matches($body, "(?:tableCachedO1_|rows_|leerFilaPorIdO1_|obtenerIndiceFilasO1_|catalogoActivo_|getSheetByName)\(\s*'([A-Za-z0-9_]+)'")) {
      $shName = $mr.Groups[1].Value
      [void]$reads.Add($shName)
      [void]$knownSheets.Add($shName)
    }
    foreach ($mw in [regex]::Matches($body, "(?:append_|appendLote_|update_|updatePorIdO1_|updateLotePorIdO1_|reemplazarFilaPorId_|eliminarFilasDesc_)\(\s*'([A-Za-z0-9_]+)'")) {
      $shName = $mw.Groups[1].Value
      [void]$writes.Add($shName)
      [void]$knownSheets.Add($shName)
    }

    foreach ($shName in $reads) {
      $sheetEdges += [ordered]@{ from = $cur.name; file = $f.Name; sheet = $shName; mode = 'read' }
    }
    foreach ($shName in $writes) {
      $sheetEdges += [ordered]@{ from = $cur.name; file = $f.Name; sheet = $shName; mode = 'write' }
    }

    $functions += [ordered]@{
      name     = $cur.name
      file     = $f.Name
      layer    = 'backend-gas'
      line     = $cur.line
      endLine  = $endLine
      public   = $isPublic
      lock     = $usesLock
      roles    = @($roles | Sort-Object)
      reads    = @($reads | Sort-Object)
      writes   = @($writes | Sort-Object)
    }
  }
}

# 2. Analizar archivos .html (includes, funciones JS, RPC api('...'), TeleOpsStore)
foreach ($f in $htmlFiles) {
  $raw = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8)
  $lines = [System.IO.File]::ReadAllLines($f.FullName, [System.Text.Encoding]::UTF8)
  $filesMeta += [ordered]@{
    file  = $f.Name
    layer = 'frontend-html'
    lines = $lines.Count
    kb    = [math]::Round($f.Length / 1024.0, 1)
  }

  # <?!= include('...') ?>
  foreach ($mi in [regex]::Matches($raw, "include\(\s*'([^']+)'\s*\)")) {
    $includeEdges += [ordered]@{ from = $f.Name; to = $mi.Groups[1].Value + '.html' }
  }

  # Funciones declaradas y llamadas RPC / TeleOpsStore por linea
  $rpcSeen = New-Object System.Collections.Generic.HashSet[string]
  $storeSeen = New-Object System.Collections.Generic.HashSet[string]
  for ($i = 0; $i -lt $lines.Count; $i++) {
    $ln = $lines[$i]
    $lineNum = $i + 1

    if ($ln -match '^\s*(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(') {
      $fnName = $Matches[1]
      $functions += [ordered]@{
        name   = $fnName
        file   = $f.Name
        layer  = 'frontend-html'
        line   = $lineNum
        public = $false
      }
    } elseif ($ln -match '^\s*window\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s+)?function') {
      $fnName = $Matches[1]
      $functions += [ordered]@{
        name   = $fnName
        file   = $f.Name
        layer  = 'frontend-html'
        line   = $lineNum
        public = $true
      }
    }

    # Llamadas RPC api('fn'...) o window.api('fn'...) o optimisticMutate({ fn: 'fn' })
    foreach ($mr in [regex]::Matches($ln, "(?:window\.)?api\(\s*'([A-Za-z0-9_]+)'")) {
      $ep = $mr.Groups[1].Value
      $key = "$($f.Name)->$ep"
      if (-not $rpcSeen.Contains($key)) {
        [void]$rpcSeen.Add($key)
        $rpcEdges += [ordered]@{
          fromFile = $f.Name
          line     = $lineNum
          endpoint = $ep
          toFile   = if ($fnToFile.ContainsKey($ep)) { $fnToFile[$ep] } else { 'UNKNOWN' }
          inPublic = $apiPublica.Contains($ep)
        }
      }
    }
    foreach ($mo in [regex]::Matches($ln, "fn\s*:\s*'([A-Za-z0-9_]+)'")) {
      $ep = $mo.Groups[1].Value
      if ($apiPublica.Contains($ep)) {
        $key = "$($f.Name)->$ep"
        if (-not $rpcSeen.Contains($key)) {
          [void]$rpcSeen.Add($key)
          $rpcEdges += [ordered]@{
            fromFile = $f.Name
            line     = $lineNum
            endpoint = $ep
            toFile   = if ($fnToFile.ContainsKey($ep)) { $fnToFile[$ep] } else { 'UNKNOWN' }
            inPublic = $true
          }
        }
      }
    }

    # Dominios TeleOpsStore
    foreach ($ms in [regex]::Matches($ln, "TeleOpsStore\.(getDomain|setDomain|invalidateDomain)\(\s*'([A-Za-z0-9_]+)'")) {
      $op = $ms.Groups[1].Value
      $dom = $ms.Groups[2].Value
      $skey = "$($f.Name):${op}:${dom}"
      if (-not $storeSeen.Contains($skey)) {
        [void]$storeSeen.Add($skey)
        $storeEdges += [ordered]@{
          file   = $f.Name
          line   = $lineNum
          op     = $op
          domain = $dom
        }
      }
    }
  }
}

# 3. Detectar endpoints publicos no llamados directamente o sin definicion
$calledEndpoints = New-Object System.Collections.Generic.HashSet[string]
foreach ($e in $rpcEdges) { [void]$calledEndpoints.Add($e.endpoint) }
$apiSorted = @($apiPublica | Sort-Object)
$unmatchedRpcs = @($rpcEdges | Where-Object { $_.toFile -eq 'UNKNOWN' -or (-not $_.inPublic) })

$sw.Stop()

# 4. Escribir docs/CODEBASE_GRAPH.json
$graph = [ordered]@{
  meta = [ordered]@{
    project        = 'SistemaGestionTickets PRINCIPAL (TeleOps OCA TICS)'
    generatedAt    = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ssK')
    elapsedMs      = $sw.ElapsedMilliseconds
    totalFiles     = $filesMeta.Count
    gasFiles       = $gsFiles.Count
    htmlFiles      = $htmlFiles.Count
    totalFunctions = $functions.Count
    apiPublicCount = $apiSorted.Count
    rpcEdgesCount  = $rpcEdges.Count
    sheetEdgesCount = $sheetEdges.Count
    storeEdgesCount = $storeEdges.Count
    sheetsCount    = $knownSheets.Count
  }
  files        = $filesMeta
  apiPublica   = $apiSorted
  sheets       = @($knownSheets | Sort-Object)
  includes     = $includeEdges
  rpcEdges     = $rpcEdges
  storeEdges   = $storeEdges
  sheetEdges   = $sheetEdges
  functions    = $functions
}

$jsonPath = Join-Path $docsDir 'CODEBASE_GRAPH.json'
$jsonStr = $graph | ConvertTo-Json -Depth 6
[System.IO.File]::WriteAllText($jsonPath, $jsonStr, (New-Object System.Text.UTF8Encoding($false)))

# 5. Generar docs/GRAFO_PROYECTO.md (mapa visual Mermaid + tablas)
$md = New-Object System.Text.StringBuilder
[void]$md.AppendLine('# Grafo Arquitectonico — SistemaGestionTickets PRINCIPAL (TeleOps)')
[void]$md.AppendLine('')
[void]$md.AppendLine("> Generado automaticamente por ``tools/generar_grafo.ps1`` el $($graph.meta.generatedAt) en $($graph.meta.elapsedMs) ms.")
[void]$md.AppendLine("> Indice consultable en O(1) para agentes: [CODEBASE_GRAPH.json](CODEBASE_GRAPH.json)")
[void]$md.AppendLine('')
[void]$md.AppendLine('## 1. Metricas Globales')
[void]$md.AppendLine('')
[void]$md.AppendLine('| Metrica | Valor |')
[void]$md.AppendLine('| :--- | ---: |')
[void]$md.AppendLine("| Modulos Backend (.gs) | $($graph.meta.gasFiles) |")
[void]$md.AppendLine("| Modulos Frontend (.html) | $($graph.meta.htmlFiles) |")
[void]$md.AppendLine("| Funciones indexadas | $($graph.meta.totalFunctions) |")
[void]$md.AppendLine("| Endpoints en API_PUBLICA_ | $($graph.meta.apiPublicCount) |")
[void]$md.AppendLine("| Aristas Frontend -> Backend (RPC) | $($graph.meta.rpcEdgesCount) |")
[void]$md.AppendLine("| Aristas Backend -> Google Sheets | $($graph.meta.sheetEdgesCount) |")
[void]$md.AppendLine("| Aristas TeleOpsStore (SWR) | $($graph.meta.storeEdgesCount) |")
[void]$md.AppendLine("| Hojas de BD referenciadas | $($graph.meta.sheetsCount) |")
[void]$md.AppendLine('')

# Diagrama Mermaid Frontend -> Backend (agrupado por archivo)
[void]$md.AppendLine('## 2. Grafo de Dependencias Frontend -> Backend (RPC)')
[void]$md.AppendLine('')
[void]$md.AppendLine('```mermaid')
[void]$md.AppendLine('flowchart LR')
$pairCounts = @{}
foreach ($e in $rpcEdges) {
  if ($e.toFile -eq 'UNKNOWN') { continue }
  $k = "$($e.fromFile)|$($e.toFile)"
  if (-not $pairCounts.ContainsKey($k)) { $pairCounts[$k] = 0 }
  $pairCounts[$k]++
}
foreach ($k in ($pairCounts.Keys | Sort-Object)) {
  $parts = $k.Split('|')
  $srcId = ($parts[0] -replace '[^A-Za-z0-9]', '_')
  $dstId = ($parts[1] -replace '[^A-Za-z0-9]', '_')
  $cnt = $pairCounts[$k]
  [void]$md.AppendLine("  ${srcId}[""$($parts[0])""] -->|""$cnt RPC""| ${dstId}[""$($parts[1])""]")
}
[void]$md.AppendLine('```')
[void]$md.AppendLine('')

# Diagrama Mermaid Backend -> Sheets
[void]$md.AppendLine('## 3. Grafo Backend -> Hojas de Google Sheets')
[void]$md.AppendLine('')
[void]$md.AppendLine('```mermaid')
[void]$md.AppendLine('flowchart LR')
$shPairs = @{}
foreach ($se in $sheetEdges) {
  $k = "$($se.file)|$($se.sheet)"
  if (-not $shPairs.ContainsKey($k)) { $shPairs[$k] = New-Object System.Collections.Generic.HashSet[string] }
  [void]$shPairs[$k].Add($se.mode)
}
foreach ($k in ($shPairs.Keys | Sort-Object)) {
  $parts = $k.Split('|')
  $srcId = ($parts[0] -replace '[^A-Za-z0-9]', '_')
  $dstId = 'SH_' + ($parts[1] -replace '[^A-Za-z0-9]', '_')
  $modes = (@($shPairs[$k] | Sort-Object) -join '+')
  [void]$md.AppendLine("  ${srcId}[""$($parts[0])""] -->|""$modes""| ${dstId}[(""$($parts[1])"")]")
}
[void]$md.AppendLine('```')
[void]$md.AppendLine('')

# Tabla de modulos y tamanos
[void]$md.AppendLine('## 4. Inventario de Modulos (27 Runtime)')
[void]$md.AppendLine('')
[void]$md.AppendLine('| Archivo | Capa | Lineas | KB | Funciones |')
[void]$md.AppendLine('| :--- | :--- | ---: | ---: | ---: |')
foreach ($fm in ($filesMeta | Sort-Object layer, file)) {
  $fnCnt = @($functions | Where-Object { $_.file -eq $fm.file }).Count
  [void]$md.AppendLine("| ``$($fm.file)`` | $($fm.layer) | $($fm.lines) | $($fm.kb) | $fnCnt |")
}
[void]$md.AppendLine('')

# Tabla de Dominios SWR TeleOpsStore
[void]$md.AppendLine('## 5. Mapa de Dominios SWR (`TeleOpsStore`)')
[void]$md.AppendLine('')
[void]$md.AppendLine('| Dominio | Archivos que leen/escriben/invalidan |')
[void]$md.AppendLine('| :--- | :--- |')
$domGroups = $storeEdges | Group-Object domain | Sort-Object Name
foreach ($dg in $domGroups) {
  $usos = ($dg.Group | ForEach-Object { "``$($_.file)`` ($($_.op))" } | Select-Object -Unique) -join ', '
  [void]$md.AppendLine("| ``$($dg.Name)`` | $usos |")
}
[void]$md.AppendLine('')

[void]$md.AppendLine('## 6. Como Regenerar y Consultar')
[void]$md.AppendLine('')
[void]$md.AppendLine('```powershell')
[void]$md.AppendLine('# Regenerar tras cambios:')
[void]$md.AppendLine('.\tools\generar_grafo.ps1')
[void]$md.AppendLine('')
[void]$md.AppendLine('# Consultar donde vive una funcion y sus lineas exactas:')
[void]$md.AppendLine('(Get-Content .\docs\CODEBASE_GRAPH.json | ConvertFrom-Json).functions | Where-Object name -match "aprobarTicket"')
[void]$md.AppendLine('')
[void]$md.AppendLine('# Ver quien llama a un endpoint RPC:')
[void]$md.AppendLine('(Get-Content .\docs\CODEBASE_GRAPH.json | ConvertFrom-Json).rpcEdges | Where-Object endpoint -eq "listarTicketsPaginado"')
[void]$md.AppendLine('```')

$mdPath = Join-Path $docsDir 'GRAFO_PROYECTO.md'
[System.IO.File]::WriteAllText($mdPath, $md.ToString(), (New-Object System.Text.UTF8Encoding($false)))

Write-Output ("OK: Grafo generado en $($sw.ElapsedMilliseconds) ms -> files=$($graph.meta.totalFiles), funcs=$($graph.meta.totalFunctions), apiPublic=$($graph.meta.apiPublicCount), rpcEdges=$($graph.meta.rpcEdgesCount), sheetEdges=$($graph.meta.sheetEdgesCount), storeEdges=$($graph.meta.storeEdgesCount), unmatchedRpcs=$($unmatchedRpcs.Count)")
if ($unmatchedRpcs.Count -gt 0) {
  Write-Output "WARN unmatched RPCs:"
  $unmatchedRpcs | ForEach-Object { Write-Output ("  - $($_.fromFile):$($_.line) -> $($_.endpoint) (toFile=$($_.toFile), inPublic=$($_.inPublic))") }
}
