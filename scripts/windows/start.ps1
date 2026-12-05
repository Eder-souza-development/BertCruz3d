# start.ps1 - Inicia o banco, aplica as migrations e sobe a aplicacao, aguardando disponibilidade.
$ErrorActionPreference = 'Stop'   # qualquer erro interrompe o script
# Trabalha sempre a partir da pasta do projeto, mesmo se chamado de outro lugar
Set-Location (Resolve-Path "$PSScriptRoot\..\..")
# 1) O Docker Desktop precisa estar aberto
docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Docker Desktop nao esta em execucao." -ForegroundColor Red; exit 1 }
# 2) O .env guarda chaves e senhas locais (nao vem no Git)
if (-not (Test-Path .env)) { Write-Host "[ERRO] Arquivo .env ausente. Copie .env.example para .env e preencha." -ForegroundColor Red; exit 1 }
# Pastas externas de backup e controle (bind mounts do backup-worker)
$envText = Get-Content .env -Raw
foreach ($k in "BACKUP_HOST_DIR","BACKUP_CONTROL_DIR") { if ($envText -match "(?m)^$k=(.+)$") { New-Item -ItemType Directory -Force -Path $Matches[1].Trim() | Out-Null } }
# 3) Banco PostgreSQL: sobe e espera ficar saudavel
Write-Host "Iniciando o banco de dados..."
docker compose up -d db
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Falha ao iniciar o banco." -ForegroundColor Red; exit 1 }
for ($i = 0; $i -lt 40; $i++) {
  if ((docker inspect -f "{{.State.Health.Status}}" bertcruz3d-db) -eq "healthy") { break }
  Start-Sleep 2
}
# Migrations (idempotentes) e papel restrito da aplicacao
npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Falha ao aplicar as migrations." -ForegroundColor Red; exit 1 }
node scripts/db/setup.mjs
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Falha ao preparar o papel da aplicacao." -ForegroundColor Red; exit 1 }
# 4) Constroi (se mudou) e sobe a aplicacao e o backup-worker
Write-Host "Iniciando aplicacao..."
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { Write-Host "[ERRO] Falha ao iniciar a aplicacao." -ForegroundColor Red; exit 1 }
# 5) Aguarda a Home responder (ate ~2 min) antes de dizer que esta pronto
for ($i = 0; $i -lt 40; $i++) {
  try { if ((Invoke-WebRequest http://localhost:3000 -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { Write-Host "Sistema disponivel em http://localhost:3000" -ForegroundColor Green; exit 0 } } catch {}
  Start-Sleep 3
}
Write-Host "[ERRO] A aplicacao nao respondeu a tempo. Veja: docker compose logs" -ForegroundColor Red; exit 1
