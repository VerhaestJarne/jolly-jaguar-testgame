# Bouwt game.zip voor een release: game.json, screen.html, controller.html en assets/ bovenaan.
# Gebruik tar (Windows 10+, macOS, Linux): Compress-Archive in PowerShell 5.1 schrijft backslashes in
# de paden, en die weigert het platform (UNSAFE_PATH).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'

if (Test-Path $dist) { Remove-Item -Recurse -Force $dist }
New-Item -ItemType Directory -Force (Join-Path $dist 'assets') | Out-Null

Copy-Item (Join-Path $root 'game.json') $dist
Copy-Item (Join-Path $root 'src\*') $dist -Recurse -Force
Copy-Item (Join-Path $root 'sdk\game-sdk.js') (Join-Path $dist 'assets\game-sdk.js')

$zip = Join-Path $root 'game.zip'
if (Test-Path $zip) { Remove-Item -Force $zip }
Push-Location $dist
try { tar.exe -a -cf $zip game.json screen.html controller.html assets } finally { Pop-Location }
Write-Output "game.zip klaar: $zip"
