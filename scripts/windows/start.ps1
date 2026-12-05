# start.ps1 - Inicia Supabase local e a aplicacao, aguardando disponibilidade.
$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Docker Desktop nao esta em execucao." -ForegroundColor Red; exit 1 }
if (-not (Test-Path .env)) { Write-Host "[ERRO] Arquivo .env ausente. Copie .env.example para .env e preencha." -ForegroundColor Red; exit 1 }
# Pastas externas de backup e controle (bind mounts do backup-worker)
$envText = Get-Content .env -Raw
foreach ($k in "BACKUP_HOST_DIR","BACKUP_CONTROL_DIR") { if ($envText -match "(?m)^$k=(.+)$") { New-Item -ItemType Directory -Force -Path $Matches[1].Trim() | Out-Null } }
Write-Host "Iniciando Supabase local..."
npx supabase start
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Falha ao iniciar o Supabase." -ForegroundColor Red; exit 1 }
Write-Host "Iniciando aplicacao..."
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Falha ao iniciar a aplicacao." -ForegroundColor Red; exit 1 }
for ($i = 0; $i -lt 40; $i++) {
  try { if ((Invoke-WebRequest http://localhost:3000 -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { Write-Host "Sistema disponivel em http://localhost:3000" -ForegroundColor Green; exit 0 } } catch {}
  Start-Sleep 3
}
Write-Host "[ERRO] A aplicacao nao respondeu a tempo. Veja: docker compose logs" -ForegroundColor Red; exit 1
