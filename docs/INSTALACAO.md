# Instalação no Windows 10

Convenção: **[PowerShell]** = Windows; **[WSL]** = terminal Ubuntu; **[Container]** = dentro de um container Docker. Este projeto roda por inteiro a partir do PowerShell; o WSL 2 é usado pelo Docker Desktop por baixo, sem exigir comandos seus.

## 1. Pré-requisitos
Windows 10 build 19044+ (64 bits), 8 GB de RAM (recomendado), 20 GB livres, virtualização ativa, Docker Desktop, WSL 2 com Ubuntu, Git, Node.js 20+ (testado com 22).

## 2. Verificar a virtualização
Gerenciador de Tarefas → Desempenho → CPU → "Virtualização: Habilitada". Se desabilitada, ative na BIOS (o projeto não altera a BIOS).

## 3. WSL 2 **[PowerShell como administrador]**
```
wsl --install -d Ubuntu
wsl --set-default-version 2
wsl -l -v          # Ubuntu deve aparecer com VERSION 2
```
## 4. Docker Desktop
Instale, abra e marque *Settings → General → Use the WSL 2 based engine*. Confirme: `docker info` e `docker compose version`.

## 5. Banco de dados e login
Nada a instalar à parte: o PostgreSQL 17 sobe como container do próprio projeto (`docker-compose.yml`) e o login usa o Better Auth, cujas tabelas ficam no mesmo banco. Não há Supabase. As imagens das vendas ficam num volume Docker.

## 6. Obter o projeto e instalar
```
cd "C:\caminho\do\projeto"
npm ci
```
(O caminho pode conter espaços; os scripts tratam isso.)

## 7. Validar o ambiente
```
powershell -ExecutionPolicy Bypass -File scripts\windows\setup.ps1
```
Somente leitura; não instala nada. Avisos de "porta em uso" são normais se o sistema já estiver rodando.

## 8. Variáveis de ambiente (`.env`)
`copy .env.example .env`. **Nunca versione nem compartilhe o `.env`.** Gere cada segredo com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

| Variável | Para quê |
|---|---|
| `APP_PORT`, `NEXT_PUBLIC_APP_URL` | porta e endereço do sistema (somente `127.0.0.1`) |
| `DB_PORT` | porta do banco **neste computador** (padrão 5433, só `127.0.0.1`); os containers usam `db:5432` |
| `DB_ADMIN_PASSWORD` | senha do superusuário `postgres` do container do banco (migrations e backup) |
| `DIRECT_URL` | conexão administrativa usada pelos scripts no computador (mesma senha de `DB_ADMIN_PASSWORD`) |
| `DATABASE_URL`, `APP_DB_PASSWORD` | conexão do papel restrito `bertcruz_app`; escolha uma senha forte para `APP_DB_PASSWORD` (diferente da de exemplo) |
| `BETTER_AUTH_SECRET` | segredo do login (64 caracteres hexadecimais aleatórios). Trocar encerra todas as sessões |
| `STORAGE_SIGNING_SECRET` | segredo das URLs temporárias de imagens (64 hexadecimais aleatórios) |
| `BACKUP_HOST_DIR`, `BACKUP_CONTROL_DIR` | pastas do Windows para backups e controle (padrão `C:\BertCruz3D\backups` e `...\backup-control`) |

## 9. Iniciar os serviços
```
powershell -ExecutionPolicy Bypass -File scripts\windows\start.ps1
```
Cria as pastas de backup, sobe o banco, **aplica as migrations e prepara o papel `bertcruz_app` automaticamente** (na primeira vez baixa imagens: demora) e depois sobe a aplicação + backup-worker (`docker compose up -d --build`).

## 10. Migrations e papel do aplicativo (manual, se precisar)
```
npm run db:migrate      # aplica prisma/migrations (SQL escrito à mão)
npm run db:setup        # habilita o login do papel bertcruz_app com a senha do .env
```
Ambos são idempotentes e já são executados pelo `start.ps1`.

## 11. Criar o administrador inicial
```
npm run admin:create -- --email seu@email.com --name "Seu Nome Completo"
```
A senha (mínimo 8 caracteres) é pedida no terminal, sem eco, e não é gravada em arquivo (só o hash, no banco). O comando também cria a configuração de preço padrão (R$ 55,00 por 100 g) sem sobrescrever valores existentes.

## 12. Acessar
<http://localhost:3000> (Home) → **Entrar** → `/admin/login`. **Esqueceu a senha?** Não há e-mail de recuperação (não existe serviço de e-mail). No computador do sistema, rode `npm run admin:reset-password -- --email seu@email.com`: a nova senha é pedida no terminal e todas as sessões abertas são encerradas.

## 13. Encerrar / reiniciar
`scripts\windows\stop.ps1` (preserva todos os dados; nunca apaga volumes) · `scripts\windows\restart.ps1`.

## 14. Conteúdo da Home
A logo oficial já está aplicada (`public/logo.png`, ícone `src/app/icon.png`, original em `branding/`). Edite `src/config/site.ts` (texto, contatos) e coloque imagens em `public/home/`. Nada é inventado: sem dados, a Home mostra avisos discretos. Depois: `docker compose up -d --build`.
