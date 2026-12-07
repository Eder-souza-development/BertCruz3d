# Arquitetura

```
Navegador ── http://127.0.0.1:3000 ──► bertcruz3d-app (Next.js: páginas + APIs)
                                          │  DATABASE_URL (papel restrito)  ──► bertcruz3d-db (PostgreSQL 17, rede interna "db:5432")
                                          │  /images (volume)  ◄── imagens das vendas (URLs assinadas em /api/files)
                                          └─ /control (JSON) ◄──► bertcruz3d-backup-worker ──► pg_dump / cópia de /images
                                                                    └─ /backups (pasta do Windows)
```
Containers (Docker Compose): `bertcruz3d-db`, `bertcruz3d-app`, `bertcruz3d-backup-worker`. Não há Supabase: o **login é do Better Auth** (tabelas `user`, `session`, `account`, `verification` no schema `app`; o cadastro público é desligado e não há rota HTTP do Better Auth, só chamadas de servidor) e as **imagens ficam em disco**, num volume privado compartilhado com o worker. O navegador nunca fala com o banco nem com o disco.

## Código
- `src/modules/<domínio>`: regras e acesso a dados (auth, pricing, settings, orders, orders/images, dashboard, backup).
- `src/app`: páginas e Route Handlers (`adminRoute` aplica Origin, autenticação, validação Zod e erros seguros).
- `prisma/`: schema (schema `app`: 5 tabelas de negócio — `profiles`, `orders`, `order_images`, `pricing_settings`, `price_calculations` — e 4 do Better Auth) e migrations SQL manuais (CHECKs, triggers, índices parciais, RLS, privilégios).
- `src/lib/auth.ts` (Better Auth), `src/lib/storage` (imagens em disco + URLs assinadas) e `src/app/api/files` (entrega da imagem com assinatura HMAC válida por 5 minutos).
- `backup-worker/`: serviço independente em Node puro.

## Regras de negócio (resumo)
- **Venda:** produto, comprador, valor (R$, 2 casas, > 0), data (civil, America/Sao_Paulo), descrição/observações opcionais e **link opcional do modelo no MakerWorld** (só https em `makerworld.com`/`makerworld.com.cn`, validado na aplicação — `src/lib/makerworld.ts` — e por CHECK no banco; aparece como link nos detalhes da venda). Status: `PENDING → COMPLETED|CANCELLED`; `COMPLETED → PENDING` (reabrir); `CANCELLED → PENDING` (restaurar). Cancelada é somente leitura. Sem exclusão definitiva. Datas de conclusão/cancelamento definidas pelo servidor.
- **Imagens:** até 5 por venda, JPG/PNG/WEBP até 5 MB, uma principal; ordem de upload e idempotência por UUID do cliente.
- **Calculadora:** preço = peso × (referência ÷ 100 g), arredondado **para cima ao centavo**, `decimal.js`; referência padrão R$ 55,00/100 g (editável); histórico é salvo manualmente e guarda um **snapshot** do preço usado.
- **Dashboard:** 7 indicadores, rosca por status, barras mensais de concluídas (pelo mês da conclusão), 5 registros recentes; filtro de período aplicado à **data da venda**.
- **Dinheiro** trafega como texto decimal; nunca como número de ponto flutuante.

## Decisões relevantes
Código mantido na pasta do Windows (não no WSL); sharp para imagens; agendador próprio no worker (em vez de cron) para recarregar configuração e recuperar horários perdidos; pg_dump só do schema `app` (inclui usuários e sessões do Better Auth) mais cópia da pasta de imagens; comunicação app↔worker por JSON em diretório compartilhado (uid 10001 nos dois containers).
