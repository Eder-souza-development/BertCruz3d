<#
  backup.ps1 - Solicita um backup manual ao backup-worker (o mesmo mecanismo do botao "Gerar backup agora") e acompanha o resultado.
  Uso: powershell -ExecutionPolicy Bypass -File scripts\windows\backup.ps1
#>
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
docker ps --filter "name=bertcruz3d-backup-worker" --filter "status=running" --format "{{.Names}}" | Out-String | ForEach-Object { if (-not $_.Trim()) { Write-Host "[ERRO] backup-worker nao esta em execucao. Execute scripts\windows\start.ps1" -ForegroundColor Red; exit 1 } }
docker compose exec -T backup-worker node cli.mjs backup
exit $LASTEXITCODE
