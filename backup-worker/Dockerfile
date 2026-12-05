# backup-worker: Node + ferramentas PostgreSQL 17 (mesma versao major do banco) + tar GNU.
FROM node:22-alpine
# uid/gid fixos e iguais aos da aplicacao: ambos leem/escrevem o diretorio de controle com permissao restrita (0600).
RUN apk add --no-cache postgresql17-client tar tzdata \
 && addgroup -S -g 10001 app && adduser -S -u 10001 -G app app \
 && mkdir -p /control /backups /work /images && chown -R app:app /control /backups /work /images
WORKDIR /app
COPY --chown=app:app *.mjs ./
ENV NODE_ENV=production TZ=America/Sao_Paulo
USER app
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node healthcheck.mjs
CMD ["node", "worker.mjs"]
