#!/usr/bin/env bash
# Restauracao controlada. Uso:
#   scripts/linux/restore.sh NOME.tar.gz --testar      (banco temporario isolado; nao altera o sistema)
#   scripts/linux/restore.sh NOME.tar.gz               (substitui os dados; pede a palavra RESTAURAR)
#   scripts/linux/restore.sh --liberar                 (libera a manutencao apos restauracao interrompida)
set -euo pipefail
cd "$(dirname "$0")/../.."
base=(docker compose run --rm --no-deps backup-worker node restore.mjs)
if [[ "${1:-}" == "--liberar" ]]; then "${base[@]}" release; exit; fi
[[ -n "${1:-}" ]] || { echo "Informe o nome do arquivo de backup." >&2; exit 1; }
nome="$(basename "$1")"
if [[ "${2:-}" == "--testar" ]]; then "${base[@]}" verify "$nome"; else "${base[@]}" restore "$nome"; fi
