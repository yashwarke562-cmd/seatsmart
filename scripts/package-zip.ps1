$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$OutZip = Join-Path $ProjectRoot "seatsmart.zip"
$StagingDir = Join-Path ([System.IO.Path]::GetTempPath()) ("seatsmart-pack-" + [Guid]::NewGuid().ToString("N"))

if (Test-Path $OutZip) {
  Remove-Item -Force $OutZip
}

New-Item -ItemType Directory -Path $StagingDir | Out-Null

$ExcludeDirs = @("node_modules", ".next", ".git", "coverage", "out", "build")
$ExcludeFiles = @(".env", ".env.local", "seatsmart.zip", "tsconfig.tsbuildinfo")

function Copy-FilteredTree {
  param([string]$Source, [string]$Dest)

  Get-ChildItem -LiteralPath $Source -Force | ForEach-Object {
    $item = $_
    if ($item.PSIsContainer) {
      if ($ExcludeDirs -contains $item.Name) { return }
      $targetSub = Join-Path $Dest $item.Name
      New-Item -ItemType Directory -Path $targetSub -Force | Out-Null
      Copy-FilteredTree -Source $item.FullName -Dest $targetSub
    } else {
      if ($ExcludeFiles -contains $item.Name) { return }
      if ($item.Name -like ".env.*.local" -or $item.Extension -eq ".zip") { return }
      Copy-Item -LiteralPath $item.FullName -Destination (Join-Path $Dest $item.Name) -Force
    }
  }
}

try {
  Copy-FilteredTree -Source $ProjectRoot -Dest $StagingDir
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [System.IO.Compression.ZipFile]::CreateFromDirectory(
    $StagingDir,
    $OutZip,
    [System.IO.Compression.CompressionLevel]::Optimal,
    $false
  )
  $sizeBytes = (Get-Item $OutZip).Length
  $sizeKb = [Math]::Round($sizeBytes / 1KB, 2)
  Write-Host "Created $OutZip ($sizeKb KB)"
  if ($sizeBytes -ge 10MB) {
    throw "ZIP size ($sizeKb KB) exceeds 10 MB limit!"
  }
} finally {
  if (Test-Path $StagingDir) {
    Remove-Item -Recurse -Force $StagingDir
  }
}
