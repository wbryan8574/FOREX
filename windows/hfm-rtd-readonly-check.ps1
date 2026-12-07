# FOREX AI - HFM RTD read-only installation check
# Inspects local Windows software registration only. No broker connection or trading actions.
$ErrorActionPreference = 'Continue'
function Test-ComRegistration {
  param([string]$ProgId)
  $paths = @('Registry::HKEY_CLASSES_ROOT\' + $ProgId, 'Registry::HKEY_LOCAL_MACHINE\SOFTWARE\Classes\' + $ProgId, 'Registry::HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Classes\' + $ProgId)
  $found = @($paths | Where-Object { Test-Path -LiteralPath $_ })
  [PSCustomObject]@{ ProgId=$ProgId; Registered=($found.Count -gt 0); Locations=if ($found.Count) { $found -join '; ' } else { 'Not found' } }
}
$excel = Get-Command excel.exe -ErrorAction SilentlyContinue
$excelReg = Test-Path 'Registry::HKEY_CLASSES_ROOT\Excel.Application'
$rtd = Test-ComRegistration 'FXBlueLabs.ExcelRTD'
$cmd = Test-ComRegistration 'FXBlueLabs.ExcelCommand'
$checks = @(
  [PSCustomObject]@{ Component='Microsoft Excel'; Detected=[bool]($excel -or $excelReg); Detail=if ($excel) {$excel.Source} elseif ($excelReg) {'COM registration found'} else {'Not detected'} },
  [PSCustomObject]@{ Component='FX Blue Excel RTD'; Detected=$rtd.Registered; Detail=$rtd.Locations },
  [PSCustomObject]@{ Component='FX Blue Excel Command'; Detected=$cmd.Registered; Detail=$cmd.Locations }
)
Write-Host 'FOREX AI | HFM RTD read-only compatibility check' -ForegroundColor Cyan
Write-Host 'No broker connection or trading actions will occur.' -ForegroundColor Yellow
$checks | Format-Table -AutoSize
$report = Join-Path $PSScriptRoot 'hfm-rtd-readonly-check.txt'
$checks | Format-Table -AutoSize | Out-String | Set-Content -Path $report -Encoding UTF8
Write-Host ('Report saved to: ' + $report) -ForegroundColor Green
Write-Host 'Install RTD only from HFM official Premium Trader Tools. Do not enable Accept commands.'