<#
  test.ps1 - Executa verificacoes e testes. Exige o sistema em execucao e as variaveis E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD
  (use um administrador de TESTE, nunca o real). Uso: scripts\windows\test.ps1 [-SemE2E]
#>
param([switch]$SemE2E)
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
npx tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit 1 }
npx eslint src tests; if ($LASTEXITCODE -ne 0) { exit 1 }
npx vitest run; if ($LASTEXITCODE -ne 0) { exit 1 }
if (-not $SemE2E) {
  if (-not $env:E2E_ADMIN_EMAIL -or -not $env:E2E_ADMIN_PASSWORD) { Write-Host "[AVISO] E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD nao definidos: testes end-to-end ignorados." -ForegroundColor Yellow; exit 0 }
  npx playwright test; exit $LASTEXITCODE
}
