# Текст из docx/doc/pdf через Word на ноутбуке (бесплатно, Word уже установлен).
# Вход: JSON-файл со списком [{ "src": "...", "dst": "..." }]. Уже готовые dst пропускаются.
# Вызывает scripts/index-norms.mjs; вручную: powershell -File scripts\extract-text.ps1 jobs.json
param([Parameter(Mandatory = $true)][string]$JobsFile)

$ErrorActionPreference = 'Stop'
$jobs = Get-Content -Raw -Encoding UTF8 $JobsFile | ConvertFrom-Json
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  foreach ($job in $jobs) {
    if (Test-Path -LiteralPath $job.dst) { Write-Output "skip`t$($job.dst)"; continue }
    try {
      # Open(FileName, ConfirmConversions=false, ReadOnly=true, AddToRecentFiles=false)
      $doc = $word.Documents.Open($job.src, $false, $true, $false)
      $text = $doc.Content.Text
      $pages = $doc.ComputeStatistics(2)
      $doc.Close(0)
      [IO.File]::WriteAllText($job.dst, $text, (New-Object Text.UTF8Encoding $false))
      Write-Output "ok`t$pages`t$($text.Length)`t$($job.dst)"
    } catch {
      Write-Output "error`t$($_.Exception.Message)`t$($job.src)"
    }
  }
} finally {
  $word.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($word)
}
