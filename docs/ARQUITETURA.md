# Arquitetura

```
Navegador ── http://127.0.0.1:3000 ──► bertcruz3d-app (Next.js: páginas + APIs)
                                          │  DATABASE_URL (papel restrito)        ──► Postgres (Supabase local, 54322)
                                          │  SUPABASE_INTERNAL_URL (service role) ──► Auth / Storage (Kong, 54321)
                                          └─ /control (JSON) ◄──► bertcruz3d-backup-worker ──► pg_dump / Storage API
                                                                    └─ /backups (pasta do Windows)
```
Containers: `bertcruz3d-app`, `bertcruz3d-backup-worker` (Docker Compose) + stack Supabase local (`npx supabase start`). O navegador fala com o Supabase em `127.0.0.1:54321` apenas para o fluxo de recuperação de senha; o login é feito no servidor.

## Código
- `src/modules/<domínio>`: regras e acesso a dados (auth, pricing, settings, orders, orders/images, dashboard, backup).
- `src/app`: páginas e Route Handlers (`adminRoute` aplica Origin, autenticação, validação Zod e erros seguros).
- `prisma/`: schema (schema `app`, 5 tabelas: `profiles`, `orders`, `order_images`, `pricing_settings`, `price_calculations`) e migrations SQL manuais (CHECKs, triggers, índices parciais, RLS, privilégios).
- `backup-worker/`: serviço independente em Node puro.

## Regras de negócio (resumo)
- **Venda:** produto, comprador, valor (R$, 2 casas, > 0), data (civil, America/Sao_Paulo), descrição/observações opcionais. Status: `PENDING → COMPLETED|CANCELLED`; `COMPLETED → PENDING` (reabrir); `CANCELLED → PENDING` (restaurar). Cancelada é somente leitura. Sem exclusão definitiva. Datas de conclusão/cancelamento definidas pelo servidor.
- **Imagens:** até 5 por venda, JPG/PNG/WEBP até 5 MB, uma principal; ordem de upload e idempotência por UUID do cliente.
- **Calculadora:** preço = peso × (referência ÷ 100 g), arredondado **para cima ao centavo**, `decimal.js`; referência padrão R$ 55,00/100 g (editável); histórico é salvo manualmente e guarda um **snapshot** do preço usado.
- **Dashboard:** 7 indicadores, rosca por status, barras mensais de concluídas (pelo mês da conclusão), 5 registros recentes; filtro de período aplicado à **data da venda**.
- **Dinheiro** trafega como texto decimal; nunca como número de ponto flutuante.

## Decisões relevantes
Código mantido na pasta do Windows (não no WSL); sharp para imagens; agendador próprio no worker (em vez de cron) para recarregar configuração e recuperar horários perdidos; pg_dump de `app` + `auth` e restauração de `auth` apenas dos dados de `users`/`identities`; comunicação app↔worker por JSON em diretório compartilhado (uid 10001 nos dois containers).
