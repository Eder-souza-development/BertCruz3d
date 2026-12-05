# Operação

## Rotina
| Ação | Comando [PowerShell] |
|---|---|
| Iniciar | `scripts\windows\start.ps1` |
| Parar (dados preservados) | `scripts\windows\stop.ps1` |
| Reiniciar | `scripts\windows\restart.ps1` |
| Ver estado | `scripts\windows\status.ps1` |
| Ver logs | `scripts\windows\logs.ps1` |

Use sempre com `powershell -ExecutionPolicy Bypass -File ...` ou clicando com o botão direito → "Executar com o PowerShell".

## Atualizar a aplicação
`scripts\windows\update.ps1`: faz **backup antes**, instala dependências (`npm ci`), aplica migrations pendentes, define o papel do app e reconstrói os containers. Se o backup falhar, a atualização é cancelada. Dados são preservados (ficam em volumes do Supabase e nas pastas do Windows).

## Testes
```
npx tsc --noEmit ; npx eslint src tests ; npx vitest run        # unitários e de banco
```
Testes de ponta a ponta (navegador) exigem o sistema rodando e um administrador **de teste** (nunca o real):
```
$env:E2E_ADMIN_EMAIL="teste@example.com"; $env:E2E_ADMIN_PASSWORD="..."
npx playwright install chromium    # uma vez
npx playwright test
```
`scripts\windows\test.ps1` executa tudo em sequência. Testes criam vendas de teste; elas devem ser removidas em ambiente real (ver docs/TESTES.md).

## PowerShell × Bash
| Tarefa | PowerShell (Windows) | Bash (WSL/Linux) |
|---|---|---|
| Variável de ambiente | `$env:VAR="x"` | `export VAR=x` |
| Encadear se der certo | `a; if ($?) { b }` | `a && b` |
| Caminho | `C:\pasta\arq` | `/mnt/c/pasta/arq` |
| Backup manual | `scripts\windows\backup.ps1` | `scripts/linux/backup.sh` |
| Restauração | `scripts\windows\restore.ps1` | `scripts/linux/restore.sh` |
Comandos `docker compose ...` são iguais nos dois. Dentro dos containers use `docker compose exec <serviço> ...`.

## Problemas comuns
| Sintoma | Causa provável | O que fazer |
|---|---|---|
| "Docker Desktop não está em execução" | Docker fechado | Abra o Docker Desktop e aguarde o ícone ficar estável |
| Página não abre | containers parados | `status.ps1`; depois `start.ps1`; `logs.ps1` |
| Imagens não carregam | Supabase parado ou URL assinada expirada (5 min) | `status.ps1`; recarregue a página |
| Login "indisponível" | Supabase parado | `npx supabase status`; `start.ps1` |
| Muitas tentativas de login | proteção contra força bruta (5 falhas/15 min) | aguarde 15 min ou reinicie o container da aplicação |
| Seção Backup mostra "Indisponível" | backup-worker parado | `docker compose up -d backup-worker`; `docker compose logs backup-worker` |
| Sistema "em manutenção" | restauração interrompida | conclua a restauração ou `restore.ps1 -Liberar` |
| Porta em uso | outro programa na 3000/5432x | feche o programa ou altere `APP_PORT` |
| `EACCES` no backup-worker | pastas criadas por outro usuário | apague o conteúdo de `backup-control` (não o de `backups`) e reinicie o worker |

## Computador desligado/suspenso
Backups automáticos só rodam com o computador ligado, o Docker e os serviços ativos. Ao voltar, o worker faz **uma** cópia de recuperação do horário perdido (se o automático estiver ativado). Nada disso é garantido com o computador desligado.
