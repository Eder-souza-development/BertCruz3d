#!/usr/bin/env bash
# Sobe o sistema no servidor: banco -> migrations -> papel do app -> aplicacao + Caddy. Equivale ao start.ps1.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ -f .env ]] || { echo "[ERRO] .env ausente. Rode scripts/linux/gen-env.sh dominio.com.br" >&2; exit 1; }
set -a; source .env; set +a
# Pastas de backup/controle pertencem ao usuario dos containers (uid 10001)
for d in "$BACKUP_HOST_DIR" "$BACKUP_CONTROL_DIR"; do
  sudo mkdir -p "$d"; sudo chown -R 10001:10001 "$d"
done
echo "Iniciando o banco de dados..."
docker compose up -d db
for _ in $(seq 40); do
  [[ "$(docker inspect -f '{{.State.Health.Status}}' bertcruz3d-db)" == "healthy" ]] && break
  sleep 2
done
npx prisma migrate deploy
node scripts/db/setup.mjs
echo "Iniciando aplicacao..."
docker compose up -d --build
for _ in $(seq 40); do
  if curl -fsS -o /dev/null "http://127.0.0.1:${APP_PORT:-3000}"; then echo "Sistema disponivel em ${NEXT_PUBLIC_APP_URL}"; exit 0; fi
  sleep 3
done
echo "[ERRO] A aplicacao nao respondeu a tempo. Veja: docker compose logs" >&2; exit 1
