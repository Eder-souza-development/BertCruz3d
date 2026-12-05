<#
  update.ps1 - Atualiza a aplicacao: faz backup antes, reconstroi as imagens e aplica migrations pendentes.
#>
$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
Write-Host "1/4 Backup de seguranca antes da atualizacao..."
& "$PSScriptRoot\backup.ps1"
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Backup falhou; atualizacao cancelada." -ForegroundColor Red; exit 1 }
Write-Host "2/4 Dependencias..."; npm ci
Write-Host "3/4 Migrations pendentes..."; npm run db:migrate; if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Migrations falharam." -ForegroundColor Red; exit 1 }; npm run db:setup
Write-Host "4/4 Reconstruindo e reiniciando..."; docker compose up -d --build
Write-Host "Atualizacao concluida." -ForegroundColor Green
