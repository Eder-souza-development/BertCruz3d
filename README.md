# BertCruz3D — Sistema administrativo de vendas e precificação 3D

Sistema interno, de **um único administrador**, para uma empresa de impressão 3D: registro manual de vendas (um produto por venda), imagens, ciclo de vida (a fazer → concluída/cancelada), dashboard, calculadora de preço por gramas com histórico e backups. Roda **localmente no Windows 10** (Docker Desktop + WSL 2; banco PostgreSQL em container).

> **Fora do escopo (de propósito):** clientes cadastrados, pagamentos, auditoria comercial, histórico de status, itens múltiplos por venda, exclusão definitiva de vendas, loja pública.

## Início rápido (Windows)

| # | Passo | Onde | Comando |
|---|---|---|---|
| 1 | Validar o ambiente | PowerShell | `powershell -ExecutionPolicy Bypass -File scripts\windows\setup.ps1` |
| 2 | Criar o `.env` (ver [docs/INSTALACAO.md](docs/INSTALACAO.md)) | PowerShell | `copy .env.example .env` e preencher |
| 3 | Instalar dependências | PowerShell | `npm ci` |
| 4 | Iniciar tudo | PowerShell | `powershell -ExecutionPolicy Bypass -File scripts\windows\start.ps1` |
| 5 | Migrations + papel do app | — | já feitas pelo `start.ps1` (manual: `npm run db:migrate` e `npm run db:setup`) |
| 6 | Criar o administrador | PowerShell | `npm run admin:create -- --email SEU@EMAIL --name "Seu Nome"` (a senha é digitada, nunca gravada) |
| 7 | Abrir | Navegador | <http://localhost:3000> → **Entrar** (`/admin/login`) |

Parar: `scripts\windows\stop.ps1` · Reiniciar: `scripts\windows\restart.ps1` · Estado: `scripts\windows\status.ps1` · Logs: `scripts\windows\logs.ps1`.

## Documentação

- [docs/INSTALACAO.md](docs/INSTALACAO.md) — pré-requisitos, virtualização, WSL 2, Docker, `.env`, primeira execução, admin.
- [docs/OPERACAO.md](docs/OPERACAO.md) — dia a dia: iniciar/parar, atualizar, testes, PowerShell × Bash, problemas comuns.
- [docs/BACKUP-RESTAURACAO.md](docs/BACKUP-RESTAURACAO.md) — configuração, backup manual/automático, restauração, recuperação após reinstalação.
- [docs/SEGURANCA.md](docs/SEGURANCA.md) — modelo de segurança, segredos, criptografia (pendente), cópia externa.
- [docs/ARQUITETURA.md](docs/ARQUITETURA.md) — stack, componentes, decisões e regras de negócio.
- [docs/IMPLANTACAO-AWS.md](docs/IMPLANTACAO-AWS.md) — publicar em servidor Linux (AWS Lightsail) com HTTPS no domínio próprio.
- [docs/DEPLOY-AUTOMATICO.md](docs/DEPLOY-AUTOMATICO.md) — testes e deploy automáticos a cada push (GitHub Actions).
- [docs/PASSO-A-PASSO-NO-AR.md](docs/PASSO-A-PASSO-NO-AR.md) — relato comentado de como o site foi colocado no ar.
- [docs/SEO-GOOGLE.md](docs/SEO-GOOGLE.md) — SEO, Search Console, sitemap, Analytics (LGPD) e o que depende de você.
- [docs/TESTES.md](docs/TESTES.md) — o que foi testado, resultados e limitações conhecidas.

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind · shadcn/ui · Prisma 7 + PostgreSQL 17 · Better Auth (login) · imagens em disco · Docker Compose · backup-worker (Node + pg_dump) · Vitest · Playwright.

## Estrutura

```
src/app, src/components, src/modules, src/lib   aplicação (páginas, APIs, regras)
prisma/                                          schema e migrations SQL
backup-worker/                                   serviço de backup e script de restauração
scripts/windows, scripts/linux, scripts/db, scripts/auth   automação
tests/unit, tests/db, tests/e2e                  testes
docs/                                            documentação
```
