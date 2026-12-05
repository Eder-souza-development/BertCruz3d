<#
  restore.ps1 - Restauracao controlada de um backup. Nunca ocorre automaticamente.
  Testar (banco temporario isolado, NAO altera o sistema):
    powershell -ExecutionPolicy Bypass -File scripts\windows\restore.ps1 -Arquivo bertcruz3d_backup_..._daily_xxxxxxxx.tar.gz -Testar
  Restaurar de verdade (pede a palavra RESTAURAR; cria backup de seguranca antes):
    powershell -ExecutionPolicy Bypass -File scripts\windows\restore.ps1 -Arquivo bertcruz3d_backup_..._daily_xxxxxxxx.tar.gz
  Liberar manutencao apos restauracao interrompida:
    powershell -ExecutionPolicy Bypass -File scripts\windows\restore.ps1 -Liberar
#>
param([string]$Arquivo, [switch]$Testar, [switch]$Liberar, [switch]$SemBackupDeSeguranca)
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Docker Desktop nao esta em execucao." -ForegroundColor Red; exit 1 }
$base = @('compose','run','--rm','--no-deps','backup-worker','node','restore.mjs')
if ($Liberar) { & docker @base release; exit $LASTEXITCODE }
if (-not $Arquivo) { Write-Host "[ERRO] Informe -Arquivo NOME.tar.gz (veja a pasta de backups ou Configuracoes no sistema)." -ForegroundColor Red; exit 1 }
$nome = Split-Path $Arquivo -Leaf
if ($Testar) { & docker @base verify $nome; exit $LASTEXITCODE }
Write-Host "ATENCAO: a restauracao SUBSTITUI os dados atuais pelos do backup '$nome'." -ForegroundColor Yellow
$extra = @(); if ($SemBackupDeSeguranca) { $extra += '--skip-safety' }
# -it: o script pede a confirmacao digitada (RESTAURAR) no terminal
& docker compose run --rm --no-deps backup-worker node restore.mjs restore $nome @extra
exit $LASTEXITCODE
