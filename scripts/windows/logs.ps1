Set-Location (Resolve-Path "$PSScriptRoot\..\..")
docker compose logs -f --tail 100
