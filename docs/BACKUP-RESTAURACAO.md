# Backup e restauração

## Como funciona
O **backup-worker** (container próprio, sem acesso ao Docker, sem privilégios, sem portas) executa backups. A aplicação e o worker conversam por uma pasta de controle com JSON validado (`BACKUP_CONTROL_DIR`); a aplicação nunca executa comandos.

Cada backup é um arquivo `bertcruz3d_backup_AAAA-MM-DD_HH-MM-SS_TIPO_ID8.tar.gz` com:
- `database.dump` — `pg_dump -Fc` dos schemas `app` (tudo) e `auth` (usuários e hashes de senha geridos pelo Supabase; nunca senhas em texto);
- `storage/order-images/...` — as imagens, baixadas pela API do Storage;
- `manifest.json` — id, datas, fuso, tipo, versões (app, PostgreSQL, migrations, formato), schemas, buckets, contagens, tamanhos;
- `checksums.sha256` — SHA-256 de todos os arquivos.

Fluxo: verifica serviços e espaço → bloqueia gravações (poucos segundos) → exporta banco e imagens → confere consistência → libera → compacta como `.partial` → **reextrai e valida tudo** → só então publica (renomeia) → aplica retenção. Backup incompleto nunca é listado nem baixável.

Destinos (em `BACKUP_HOST_DIR`): `daily/`, `weekly/`, `monthly/`, `manual/`.

## Política padrão
Automático **ativado**, diário às **03:00** (America/Sao_Paulo), retenção **7 diárias, 4 semanais, 3 mensais**. Semanal = primeira cópia automática válida de cada semana (seg–dom); mensal = primeira de cada mês (hardlink quando possível, sem duplicar). Manuais **nunca** são apagados automaticamente. Retenção só roda após a nova cópia validada e nunca remove a última cópia válida.
Configure em **Configurações → Backup e recuperação** (frequência diária/duas vezes ao dia/semanal, horário, fuso, retenção, ativar/desativar). Alterações valem sem reiniciar.

## Backup manual
- Interface: **Gerar backup agora** (funciona mesmo com o automático desativado; nunca dois ao mesmo tempo).
- PowerShell: `scripts\windows\backup.ps1` · Bash: `scripts/linux/backup.sh`.

## Baixar / copiar
Pela lista na interface (download autenticado) ou copiando `C:\BertCruz3D\backups`. **Copie periodicamente para um HD/SSD externo** — backups no mesmo disco não protegem contra falha física dele.

## Restauração (somente por ação explícita, nunca por botão)
1. **Teste primeiro** (não altera o sistema; restaura num banco temporário e confere contagens, relacionamentos, imagens principais, preço e indicadores):
   `powershell -ExecutionPolicy Bypass -File scripts\windows\restore.ps1 -Arquivo NOME.tar.gz -Testar`
2. **Restauração real** (substitui os dados atuais):
   `powershell -ExecutionPolicy Bypass -File scripts\windows\restore.ps1 -Arquivo NOME.tar.gz`
   Valida arquivo/manifesto/checksums e compatibilidade (mesmo PostgreSQL major e **mesmas migrations**; caso contrário recusa), pede que você digite `RESTAURAR`, entra em modo manutenção, cria um **backup de segurança** do estado atual, restaura autenticação, banco e imagens, valida o resultado e só então libera o sistema. Alterações posteriores à data do backup são perdidas; usuários precisarão entrar novamente.
3. Se falhar no meio, o sistema **permanece em manutenção**. Corrija e repita, ou restaure o backup de segurança. Para liberar manualmente: `restore.ps1 -Liberar`.
Opção `-SemBackupDeSeguranca` existe, mas só use se aceitar o risco.

Um backup só é **operacionalmente confiável após um teste de restauração bem-sucedido** — faça `-Testar` regularmente.

## Recuperação após reinstalação do ambiente
Guarde **separadamente dos backups** (cofre de senhas, outro dispositivo): o conteúdo do `.env` (chaves e senhas) e o e-mail do administrador.
1. Instale Docker/WSL/Node e obtenha o projeto (docs/INSTALACAO.md, passos 1–8). Use o mesmo `APP_DB_PASSWORD` ou defina novo (o papel é recriado por `db:setup`).
2. `start.ps1`, `npm run db:migrate`, `npm run db:setup` (ambiente vazio, **sem** criar admin).
3. Copie o arquivo de backup para `C:\BertCruz3D\backups\manual\` (nome original). O `restore.ps1` usa apenas o arquivo `.tar.gz` (o `.meta.json` não é necessário para restaurar).
4. `restore.ps1 -Arquivo NOME.tar.gz -Testar` e depois sem `-Testar`. Entre com o e-mail e a senha do administrador anteriores (os hashes são restaurados).
Observação: as migrations do sistema reinstalado precisam ser as mesmas do backup; atualize o projeto para a mesma versão antes.

## Limitações
- Sem criptografia dos arquivos (ver docs/SEGURANCA.md).
- Restauração testada em banco temporário e num ciclo real de substituição no ambiente local; não em segundo ambiente Supabase completo.
- Imagens órfãs no Storage (upload sem registro) não entram no backup (apenas as referenciadas pelo banco).
