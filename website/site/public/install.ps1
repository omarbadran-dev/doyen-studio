# Installs Doyen Studio's latest release on Windows.
#   irm https://doyen.onlinenow-eg.com/install.ps1 | iex
# It downloads the setup file from the project's GitHub releases
# (https://github.com/omarbadran-dev/doyen-studio/releases) to your temporary folder and runs it.
# The setup installs just for you, with no admin rights. It is not code-signed yet, so
# SmartScreen may warn: choose More info, then Run anyway.
$ErrorActionPreference = 'Stop'
$repo = 'omarbadran-dev/doyen-studio'
$releases = Invoke-RestMethod "https://api.github.com/repos/$repo/releases?per_page=30"
$asset = $releases | Where-Object { $_.tag_name -like 'studio-v*' } | ForEach-Object { $_.assets } |
  Where-Object { $_.name -like 'doyen-studio-*-windows-x64-setup.exe' } | Select-Object -First 1
if (-not $asset) { throw "No Windows release found yet: https://github.com/$repo/releases" }
$file = Join-Path $env:TEMP $asset.name
Write-Host "Downloading $($asset.name)"
Invoke-WebRequest $asset.browser_download_url -OutFile $file
Write-Host 'Starting the setup...'
Start-Process $file -Wait
Remove-Item $file -ErrorAction SilentlyContinue
