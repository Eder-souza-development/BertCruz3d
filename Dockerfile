# syntax=docker/dockerfile:1
# Imagem da aplicação em 3 estágios (a final é pequena: só o necessário para rodar).

# 1) deps: instala as dependências a partir do package-lock (reprodutível).
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# 2) build: gera o cliente Prisma e compila o Next.js (saída "standalone").
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate && npm run build

# 3) runner: imagem final de execução, sem código-fonte nem ferramentas de build.
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 STORAGE_DIR=/images
# uid/gid fixos e iguais aos do backup-worker: ambos leem/escrevem o diretorio de controle com permissao restrita (0600)
RUN addgroup -S -g 10001 app && adduser -S -u 10001 -G app app \
 && mkdir -p /images && chown app:app /images
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
# Roda sem privilégios de administrador.
USER app
EXPOSE 3000
# O Docker marca o container como "healthy" quando a Home responde.
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1
CMD ["node", "server.js"]
