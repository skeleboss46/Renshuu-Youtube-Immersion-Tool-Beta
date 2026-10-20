param(
  [string]$Configuration = "beta"
)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$manifestPath = Join-Path $projectRoot "manifest.json"
$manifest = Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json
$version = $manifest.version
$distRoot = Join-Path $projectRoot "dist"
$stageRoot = Join-Path $distRoot "youtube-immersion-local-$version"
$zipPath = Join-Path $distRoot "youtube-immersion-local-$version.zip"

$resolvedDistParent = [System.IO.Path]::GetFullPath($distRoot)
$resolvedStage = [System.IO.Path]::GetFullPath($stageRoot)
$resolvedZip = [System.IO.Path]::GetFullPath($zipPath)
if (!$resolvedStage.StartsWith($resolvedDistParent, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Refusing to build outside the project dist directory."
}
if (!$resolvedZip.StartsWith($resolvedDistParent, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Refusing to write the archive outside the project dist directory."
}

New-Item -ItemType Directory -Force -Path $distRoot | Out-Null
if (Test-Path -LiteralPath $stageRoot) { Remove-Item -Recurse -Force -LiteralPath $stageRoot }
if (Test-Path -LiteralPath $zipPath) { Remove-Item -Force -LiteralPath $zipPath }
New-Item -ItemType Directory -Path $stageRoot | Out-Null

$runtimeFiles = @(
  "manifest.json",
  "README.md",
  "LICENSE",
  "PRIVACY.md",
  "SECURITY.md",
  "CHANGELOG.md",
  "docs/TESTING.md"
)
$runtimeDirectories = @(
  "icons",
  "options",
  "src",
  "styles",
  "vendor"
)

foreach ($relativePath in $runtimeFiles) {
  $destination = Join-Path $stageRoot $relativePath
  $destinationParent = Split-Path -Parent $destination
  New-Item -ItemType Directory -Force -Path $destinationParent | Out-Null
  Copy-Item -LiteralPath (Join-Path $projectRoot $relativePath) -Destination $destination
}
foreach ($relativePath in $runtimeDirectories) {
  Copy-Item -Recurse -LiteralPath (Join-Path $projectRoot $relativePath) -Destination (Join-Path $stageRoot $relativePath)
}

$unexpected = Get-ChildItem -LiteralPath $stageRoot -Recurse -File | Where-Object {
  $_.FullName -match "node_modules|\\tests\\|\\scripts\\|pnpm-lock|\.env|\.log$"
}
if ($unexpected) {
  throw "Development-only files were found in the release staging directory."
}

Compress-Archive -Path (Join-Path $stageRoot "*") -DestinationPath $zipPath -CompressionLevel Optimal
$fileCount = (Get-ChildItem -LiteralPath $stageRoot -Recurse -File).Count
$archiveSize = (Get-Item -LiteralPath $zipPath).Length
Write-Output "Built $Configuration release $version"
Write-Output "Folder: $stageRoot"
Write-Output "Archive: $zipPath"
Write-Output "Files: $fileCount"
Write-Output "Archive bytes: $archiveSize"
