#!/usr/bin/env bash
# Solicita um backup manual ao backup-worker (mesmo mecanismo do botao "Gerar backup agora").
set -euo pipefail
cd "$(dirname "$0")/../.."
docker compose exec -T backup-worker node cli.mjs backup
