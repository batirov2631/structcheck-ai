# Делает PNG тестовых эскизов из test-fixtures/sketches.html (скриншот браузером Edge).
# Запуск из папки server:  powershell -ExecutionPolicy Bypass -File scripts/make-sketches.ps1
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { Write-Error 'Не найден Microsoft Edge'; exit 1 }
$dir = (Resolve-Path "$PSScriptRoot\..\test-fixtures").Path
$page = "file:///" + ($dir -replace '\\', '/') + "/sketches.html"
foreach ($k in 'beam1', 'beam2', 'slab') {
  $out = Join-Path $dir "$k.png"
  & $edge --headless=new --disable-gpu --hide-scrollbars --window-size=1000,560 --screenshot="$out" "$page`?k=$k" 2>$null
  Start-Sleep -Seconds 2
  Write-Output "$k.png: $((Get-Item $out).Length) байт"
}
