#!/usr/bin/env bash
# Estado dos containers e resposta HTTPS do dominio.
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; source .env; set +a
docker compose ps
echo; curl -sS -o /dev/null -w "HTTPS ${NEXT_PUBLIC_APP_URL}: HTTP %{http_code}\n" "${NEXT_PUBLIC_APP_URL}" || true
df -h / | tail -1
