#!/usr/bin/env bash
# Atualiza o sistema no servidor: backup ANTES, dependencias, migrations e reconstrucao. Equivale ao update.ps1.
# Uso: git pull (ou copie a nova versao) e depois scripts/linux/update.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
echo "1/4 Backup de seguranca..."; scripts/linux/backup.sh
echo "2/4 Dependencias..."; npm ci
echo "3/4 Migrations e papel do app..."; npx prisma migrate deploy; node scripts/db/setup.mjs
echo "4/4 Reconstruindo e reiniciando..."; docker compose up -d --build
echo "Atualizacao concluida."
