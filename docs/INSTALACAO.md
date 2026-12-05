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

## 5. Supabase CLI
Não precisa instalar globalmente: o projeto usa `npx supabase ...` (versão do `package.json`). A configuração está em `supabase/config.jsonc`.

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
`copy .env.example .env`. **Nunca versione nem compartilhe o `.env`.**

| Variável | Para quê |
|---|---|
| `APP_PORT`, `NEXT_PUBLIC_APP_URL` | porta e endereço do sistema (somente `127.0.0.1`) |
| `NEXT_PUBLIC_SUPABASE_URL` | endereço do Supabase para o **navegador** (`http://127.0.0.1:54321`) |
| `SUPABASE_INTERNAL_URL` | endereço do Supabase para os **containers** (`http://host.docker.internal:54321`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | chaves locais, obtidas após o primeiro `start` com `npx supabase status -o env` |
| `DIRECT_URL` | conexão administrativa (migrations e backup) |
| `DATABASE_URL`, `APP_DB_PASSWORD` | conexão do papel restrito `bertcruz_app`; escolha uma senha forte para `APP_DB_PASSWORD` (≠ `CHANGE_ME`) |
| `BACKUP_HOST_DIR`, `BACKUP_CONTROL_DIR` | pastas do Windows para backups e controle (padrão `C:\BertCruz3D\backups` e `...\backup-control`) |

## 9. Iniciar os serviços
```
powershell -ExecutionPolicy Bypass -File scripts\windows\start.ps1
```
Cria as pastas de backup, sobe o Supabase local (`npx supabase start`, na primeira vez baixa imagens: demora) e a aplicação + backup-worker (`docker compose up -d --build`). Preencha as chaves do `.env` com `npx supabase status -o env` e rode `start.ps1` de novo.

## 10. Migrations e papel do aplicativo
```
npm run db:migrate      # aplica prisma/migrations (SQL escrito à mão)
npm run db:setup        # define a senha do papel bertcruz_app e cria o bucket privado de imagens
```
Ambos são idempotentes.

## 11. Criar o administrador inicial
```
npm run admin:create -- --email seu@email.com --name "Seu Nome Completo"
```
A senha (mínimo 8 caracteres) é pedida no terminal, sem eco, e não é gravada em arquivo. O comando também cria a configuração de preço padrão (R$ 55,00 por 100 g) sem sobrescrever valores existentes.

## 12. Acessar
<http://localhost:3000> (Home) → **Entrar** → `/admin/login`. Recuperação de senha: "Esqueci a senha"; em ambiente local, o e-mail aparece no Mailpit em <http://127.0.0.1:54324>.

## 13. Encerrar / reiniciar
`scripts\windows\stop.ps1` (preserva todos os dados; nunca apaga volumes) · `scripts\windows\restart.ps1`.

## 14. Conteúdo da Home
A logo oficial já está aplicada (`public/logo.png`, ícone `src/app/icon.png`, original em `branding/`). Edite `src/config/site.ts` (texto, contatos) e coloque imagens em `public/home/`. Nada é inventado: sem dados, a Home mostra avisos discretos. Depois: `docker compose up -d --build`.
