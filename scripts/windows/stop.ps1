# stop.ps1 - Encerra com seguranca. PRESERVA volumes (nunca usa -v / --no-backup).
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
docker compose stop
Write-Host "Servicos parados. Dados preservados." -ForegroundColor Green
