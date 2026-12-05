# stop.ps1 - Encerra com seguranca. PRESERVA volumes (nunca usa -v / --no-backup).
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
docker compose stop
npx supabase stop
Write-Host "Servicos parados. Dados preservados." -ForegroundColor Green
