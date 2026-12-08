# Deploy automático (GitHub Actions → servidor AWS)

> **Estado:** o workflow e o script foram validados (`actionlint` sem erros; os passos de testes reproduzidos num PostgreSQL novo: 128 de 128), mas **ainda não rodaram no GitHub nem no servidor**. A primeira execução deve ser acompanhada pela aba *Actions*.

## Como funciona
A cada `git push` para a `main`:
1. **Testes** (job `testes`): o GitHub sobe um PostgreSQL 17 temporário e roda `tsc`, `eslint` e `vitest` (128 testes). Se algo falhar, **nada é publicado**.
2. **Deploy** (job `deploy`): só se os testes passarem **e** a variável `DEPLOY_ATIVO` for `true`. O GitHub entra no servidor por SSH e executa `scripts/linux/deploy.sh`, que faz `git pull --ff-only`, o backup de segurança, as migrations, o build e confere se o site responde.

Em *pull requests* só rodam os testes; nunca o deploy.

## Segurança do desenho
- **Chave exclusiva:** uma chave SSH nova, usada só pelo GitHub (não é a sua `.pem` nem a deploy key de leitura do repositório).
- **Chave presa a um comando:** no servidor, a chave só consegue rodar `scripts/linux/deploy.sh` (opção `command=` do `authorized_keys`), sem terminal, sem redirecionamento de portas. Se a chave vazar, quem a tiver só consegue disparar um deploy, não abrir um shell.
- **Servidor verificado:** `known_hosts` fixo no segredo + `StrictHostKeyChecking=yes`, para o GitHub recusar se o endereço apontar para outra máquina.
- **Privilégio mínimo no GitHub:** o workflow só tem permissão de leitura do repositório.
- **Deploys em fila:** um por vez (`concurrency`), e uma trava (`flock`) no servidor contra execução dupla.
- **Só avança:** `git pull --ff-only` nunca mistura código; se o servidor divergir do GitHub, o deploy falha.

## Configuração (uma vez)

### 1. No servidor (SSH): criar a chave do GitHub, presa ao script
```bash
# par de chaves novo, só para o GitHub Actions (-N "" = sem senha: roda sem intervenção)
ssh-keygen -t ed25519 -f ~/.ssh/github_actions_deploy -N "" -C "github-actions-bertcruz3d"

# libera a chave PÚBLICA no servidor, mas só para rodar o script de deploy
echo "command=\"/opt/bertcruz3d/app/scripts/linux/deploy.sh\",no-pty,no-port-forwarding,no-X11-forwarding,no-agent-forwarding $(cat ~/.ssh/github_actions_deploy.pub)" >> ~/.ssh/authorized_keys

# garante as permissões que o SSH exige
chmod 600 ~/.ssh/authorized_keys

# mostra a chave PRIVADA: copie TUDO (inclusive as linhas BEGIN/END) para o segredo SSH_PRIVATE_KEY (passo 3)
cat ~/.ssh/github_actions_deploy

# depois de copiar, apague a privada do servidor: ela só precisa existir no GitHub
shred -u ~/.ssh/github_actions_deploy ~/.ssh/github_actions_deploy.pub
```
O `deploy.sh` precisa existir no servidor e estar executável: depois de enviar este commit ao GitHub, rode **uma vez**, no servidor, `cd /opt/bertcruz3d/app && git pull`.

### 2. Impressão digital do servidor (no seu PC, PowerShell)
```powershell
# lê a identidade (chave pública) do servidor; este texto vai para o segredo SSH_KNOWN_HOSTS
ssh-keyscan -t ed25519 98.95.107.180
```
Confira que é o servidor certo: a linha `98.95.107.180 ssh-ed25519 ...` deve ser idêntica à que o seu SSH gravou no primeiro acesso, no arquivo `C:\Users\Eder\.ssh\known_hosts`. Copie a linha inteira que o `ssh-keyscan` devolve para o segredo.

### 3. No GitHub: segredos, ambiente e variável
Repositório → **Settings → Environments → New environment** → nome **`production`**. Dentro dele, em *Environment secrets*, crie:

| Segredo | Valor |
|---|---|
| `SSH_PRIVATE_KEY` | a chave privada inteira do passo 1 |
| `SSH_KNOWN_HOSTS` | a linha do `ssh-keyscan` do passo 2 |
| `SSH_HOST` | `98.95.107.180` |
| `SSH_USER` | `ubuntu` |

**Aprovação manual (opcional, recomendado no começo):** no mesmo ambiente, marque **Required reviewers** e escolha você. O deploy então espera o seu clique em *Review deployments* a cada push, depois dos testes passarem. Para automático total, deixe desmarcado.

Por último, **Settings → Secrets and variables → Actions → aba Variables → New repository variable**: nome `DEPLOY_ATIVO`, valor `true`. **Esta variável liga o deploy.** Mudar para `false` (ou apagar) pausa os deploys sem mexer em mais nada.

### 4. Primeiro teste
1. Envie este commit (`git push`) com `DEPLOY_ATIVO` ainda **desligada**: só os testes rodam. Veja a aba **Actions** ficar verde.
2. No servidor: `cd /opt/bertcruz3d/app && git pull`.
3. Ligue `DEPLOY_ATIVO = true`. Em *Actions → CI e deploy → Run workflow* (execução manual na `main`) e acompanhe os logs do job `deploy`. O fim deve mostrar `Deploy concluído: https://bertcruz3d.com.br responde`.
4. A partir daí, cada `git push` na `main` que passar nos testes atualiza o site.

## Rotina
- Trabalhe em um branch e abra um *pull request*: os testes rodam sem publicar. Ao fazer *merge* na `main`, o deploy dispara.
- Acompanhe em **Actions**; o log do job `deploy` mostra a saída do servidor, inclusive o backup e as migrations.
- Atualizações de dependências e novas migrations seguem o mesmo caminho.

## Se algo der errado
| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Job `testes` vermelho | código ou teste quebrado | corrija e envie de novo; nada foi publicado |
| `Permission denied (publickey)` no deploy | chave pública não está no `authorized_keys` ou o segredo foi copiado incompleto | refaça o passo 1; confira que `SSH_PRIVATE_KEY` tem as linhas BEGIN e END |
| `Host key verification failed` | `SSH_KNOWN_HOSTS` errado, ou o IP/servidor mudou | refaça o passo 2 |
| `Já existe um deploy em andamento` | duas execuções ao mesmo tempo | espere terminar e rode de novo |
| `git pull` falha com "Not possible to fast-forward" | alguém alterou arquivos direto no servidor | no servidor: `git status`; descarte ou guarde a alteração local e rode de novo |
| `O site não respondeu após o deploy` | build ou app falhou | no servidor: `docker compose logs --tail 100 bertcruz3d-app`; o backup feito antes do deploy continua disponível |

## Voltar atrás (rollback)
O deploy sempre avança. Para desfazer uma versão: `git revert <commit>` e `git push` (passa pelos testes e publica a versão corrigida). **Migrations não são desfeitas sozinhas**: uma migration já aplicada permanece no banco. Se uma mudança de banco der errado, restaure o backup feito antes do deploy com o código da versão anterior (ver docs/BACKUP-RESTAURACAO.md). Por isso migrations destrutivas (apagar colunas ou tabelas) merecem cuidado extra e aprovação manual no ambiente `production`.

## Limitações
- O servidor atualiza por `git pull` na `main`; não há ambiente de homologação separado.
- Os testes de ponta a ponta (Playwright, contra o Docker completo) **não** rodam no CI; continuam locais.
- Um deploy tira o app do ar por alguns instantes durante a reconstrução dos containers.
- Os runners do GitHub usam IPs variáveis; por isso a porta 22 permanece aberta ao mundo e a proteção é a chave SSH (sem senha de login).
