# Builds the ZIP to upload to the Chrome Web Store: dist\wordwise-<version>.zip
# Usage (PowerShell, in this folder):  powershell -ExecutionPolicy Bypass -File .\build.ps1
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

$version = (Get-Content manifest.json -Raw | ConvertFrom-Json).version
$include = @(
  'manifest.json', 'background.js', 'content.js', 'ai.js', 'gemini.js', 'ollama.js', 'governance.js', 'prompt.js', 'settings.js',
  'icons', 'popup', 'options'
)

New-Item -ItemType Directory -Force dist | Out-Null
$zipPath = Join-Path $PSScriptRoot "dist\wordwise-$version.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }

$root = (Get-Location).Path.TrimEnd('\') + '\'
$zip = [IO.Compression.ZipFile]::Open($zipPath, 'Create')
try {
  foreach ($item in $include) {
    foreach ($file in Get-ChildItem $item -Recurse -File) {
      # The store needs forward slashes inside the ZIP (Compress-Archive on PowerShell 5.1 writes backslashes).
      $entry = $file.FullName.Substring($root.Length).Replace('\', '/')
      [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $entry)
    }
  }
} finally { $zip.Dispose() }

Write-Host "Built dist\wordwise-$version.zip"
