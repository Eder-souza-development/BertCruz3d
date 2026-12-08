#!/usr/bin/env bash
# Deploy automático no servidor. É o ÚNICO comando que a chave do GitHub Actions pode executar
# (ver docs/DEPLOY-AUTOMATICO.md: a chave fica presa a este script por "command=" no authorized_keys).
# Passos: trava contra execução dupla -> git pull (só avanço, nunca mescla) -> update.sh (backup, migrations, build) -> confere o site.
set -euo pipefail

main() {
  cd "$(dirname "$0")/../.."

  # Trava: se já houver um deploy em andamento, este termina sem fazer nada (evita dois builds ao mesmo tempo).
  exec 9>/tmp/bertcruz3d-deploy.lock
  flock -n 9 || { echo "[ERRO] Já existe um deploy em andamento." >&2; exit 1; }

  echo "== Deploy iniciado em $(date -Is) =="
  antes="$(git rev-parse --short HEAD)"

  # --ff-only: só aceita avançar o histórico. Se o servidor tiver divergido, falha em vez de misturar código.
  git pull --ff-only
  depois="$(git rev-parse --short HEAD)"
  echo "Código: $antes -> $depois"

  # Backup de segurança, dependências, migrations e reconstrução dos containers.
  scripts/linux/update.sh

  # Confere se o site responde de verdade (até ~2 min) antes de dizer que deu certo.
  set -a; source .env; set +a
  for _ in $(seq 40); do
    if curl -fsS -o /dev/null "${NEXT_PUBLIC_APP_URL}"; then
      echo "== Deploy concluído: ${NEXT_PUBLIC_APP_URL} responde (versão $depois) =="
      return 0
    fi
    sleep 3
  done
  echo "[ERRO] O site não respondeu após o deploy. Veja: docker compose logs --tail 100 bertcruz3d-app" >&2
  return 1
}

# O bash lê o script aos poucos; como o git pull pode substituir este arquivo durante a execução,
# tudo está dentro de main() (já lido por inteiro) e o script termina com exit logo após.
main "$@"
exit $?
