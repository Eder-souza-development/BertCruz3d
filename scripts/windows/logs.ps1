# logs.ps1 - Mostra os logs da aplicacao e do backup-worker em tempo real (Ctrl+C para sair).
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
docker compose logs -f --tail 100
