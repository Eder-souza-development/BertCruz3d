#!/usr/bin/env bash
# Gera o .env de PRODUCAO com senhas e segredos aleatorios. Uso: scripts/linux/gen-env.sh bertcruz3d.com.br
# Recusa sobrescrever um .env existente. Guarde uma copia do .env em um cofre de senhas (fora do servidor).
set -euo pipefail
cd "$(dirname "$0")/../.."
dominio="${1:-}"
[[ "$dominio" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "Uso: $0 dominio.com.br" >&2; exit 1; }
[[ ! -e .env ]] || { echo ".env ja existe; nada foi alterado." >&2; exit 1; }
rnd() { openssl rand -hex "$1"; }
dbadmin="$(rnd 24)"; dbapp="$(rnd 24)"
umask 077   # arquivo legivel so pelo dono
cat > .env <<ENV
# .env de PRODUCAO (gerado em $(date +%F)). NUNCA versionar nem enviar por e-mail.
COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml
DOMAIN=${dominio}
NEXT_PUBLIC_APP_URL=https://${dominio}
APP_PORT=3000

DB_PORT=5433
DB_ADMIN_PASSWORD=${dbadmin}
APP_DB_PASSWORD=${dbapp}
DIRECT_URL=postgresql://postgres:${dbadmin}@127.0.0.1:5433/postgres
DATABASE_URL=postgresql://bertcruz_app:${dbapp}@127.0.0.1:5433/postgres

BETTER_AUTH_SECRET=$(rnd 32)
STORAGE_SIGNING_SECRET=$(rnd 32)

# Pastas no servidor (donas: uid 10001, o usuario dos containers)
BACKUP_HOST_DIR=/opt/bertcruz3d/backups
BACKUP_CONTROL_DIR=/opt/bertcruz3d/backup-control

# Copia externa criptografada (opcional; ver docs/IMPLANTACAO-AWS.md)
# OFFSITE_S3_URI=s3://NOME-DO-BUCKET/backups
# OFFSITE_GPG_PASSFILE=/opt/bertcruz3d/offsite.pass
ENV
echo ".env criado (permissao 600). Guarde uma copia dele em local seguro, fora do servidor."
