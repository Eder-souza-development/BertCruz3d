#!/usr/bin/env bash
# Envia ao S3 os backups ainda nao enviados, CRIPTOGRAFADOS com GPG (AES-256) antes de sair do servidor.
# Requer: aws cli configurado (usuario IAM com permissao so de gravar no bucket), gpg, e no .env:
#   OFFSITE_S3_URI=s3://bucket/backups   OFFSITE_GPG_PASSFILE=/opt/bertcruz3d/offsite.pass (chmod 600; guarde a frase TAMBEM fora do servidor)
# Agendar (cron do usuario que roda o sistema), depois do backup automatico das 03:00:
#   15 4 * * * /opt/bertcruz3d/app/scripts/linux/offsite-backup.sh >> /var/log/bertcruz3d-offsite.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; source .env; set +a
: "${OFFSITE_S3_URI:?defina OFFSITE_S3_URI no .env}" "${OFFSITE_GPG_PASSFILE:?defina OFFSITE_GPG_PASSFILE no .env}"
[[ -r "$OFFSITE_GPG_PASSFILE" ]] || { echo "frase de criptografia ilegivel: $OFFSITE_GPG_PASSFILE" >&2; exit 1; }
estado="${OFFSITE_STATE_DIR:-$HOME/.bertcruz3d-offsite}"   # um marcador por arquivo ja enviado (fora da pasta de backups, que pertence ao uid 10001)
mkdir -p "$estado"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
enviados=0
for f in "$BACKUP_HOST_DIR"/{daily,weekly,monthly,manual}/bertcruz3d_backup_*.tar.gz; do
  [[ -e "$f" ]] || continue
  nome="$(basename "$f")"
  [[ -e "$estado/$nome" ]] && continue
  gpg --batch --yes --quiet --symmetric --cipher-algo AES256 --passphrase-file "$OFFSITE_GPG_PASSFILE" --output "$tmp/$nome.gpg" "$f"
  aws s3 cp --only-show-errors "$tmp/$nome.gpg" "$OFFSITE_S3_URI/$nome.gpg"
  rm -f "$tmp/$nome.gpg"; : > "$estado/$nome"; enviados=$((enviados+1))
done
echo "$(date -Is) enviados: $enviados"
