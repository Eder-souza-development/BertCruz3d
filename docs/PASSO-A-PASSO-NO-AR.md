# Como o BertCruz3D foi colocado no ar (passo a passo comentado)

Este é o relato do que foi feito em 07/12/2026 para publicar o sistema em **https://bertcruz3d.com.br**, com cada comando explicado. Serve para repetir o processo (por exemplo, num servidor novo) ou para entender o que existe hoje.
O guia técnico mais geral, com a parte de backups externos, está em [IMPLANTACAO-AWS.md](IMPLANTACAO-AWS.md).

## Como ler os comandos
Há **dois lugares** onde você digita comandos, e confundi-los foi o erro mais comum:

| Onde | Como reconhecer | O que vai ali |
|---|---|---|
| **PowerShell do Windows** (seu PC) | prompt `PS C:\...>` | `ssh`, `icacls`, `nslookup`, `git push` |
| **Terminal do servidor** (por SSH) | prompt verde `ubuntu@ip-...$` | tudo que instala e roda o sistema |

Linhas que começam com `#` são comentários: explicam o comando seguinte e não precisam ser digitadas.

## Resumo da arquitetura
- **Domínio:** `bertcruz3d.com.br`, registrado no Registro.br, com o DNS do próprio Registro.br.
- **Servidor:** uma instância do AWS Lightsail (Ubuntu 24.04, 4 GB, região us-east-1) com IP estático.
- **No servidor:** containers Docker: o banco PostgreSQL, a aplicação, o backup-worker e o **Caddy** (que recebe o tráfego da internet, emite o HTTPS e repassa à aplicação).
- **Código:** vem do GitHub (repositório privado) por uma chave de leitura.

---

## Parte 1 — Domínio (Registro.br)
1. Registre `bertcruz3d.com.br` em registro.br. Valide o e-mail e pague.
2. Aguarde o status **Publicado** em *Painel → Domínios*.

## Parte 2 — Servidor (console da AWS, Lightsail)
1. **Criar instância:** Linux/Unix → *Apenas sistema operacional* → **Ubuntu 24.04 LTS** → plano **4 GB**. Nome: `bertcruz3d`. Marque **Automatic Snapshots** (cópia diária de segurança da máquina inteira).
2. **IP estático:** aba *Networking* → *Create static IP* → anexe à instância. Sem isso o IP mudaria ao reiniciar e o DNS quebraria. (O nosso foi `98.95.107.180`.)
3. **Firewall** (aba *Networking → Firewall rules*): deixe só **SSH 22**, **HTTP 80** e **HTTPS 443**. A 80 e a 443 são do Caddy: o Let's Encrypt usa a 80 para validar o domínio e a 443 serve o site.
4. **Chave SSH:** menu da conta → *Account → SSH keys* → baixe a chave padrão de us-east-1. Salve em `C:\Users\Eder\.ssh\LightsailDefaultKey-us-east-1.pem`. **É a única forma de entrar no servidor: não a compartilhe nem a perca.**

## Parte 3 — DNS (Registro.br)
Em *Painel → BERTCRUZ3D.COM.BR → Configurar endereçamento → Modo avançado → Nova entrada*, crie dois registros do tipo **A** (apontam um nome para um IP):

| Nome | Tipo | Dados |
|---|---|---|
| *(em branco)* | A | `98.95.107.180` |
| `www` | A | `98.95.107.180` |

O Registro.br não aceita `@` nem `*`: o nome em branco é o próprio domínio. Clique em **Salvar alterações**. Um aviso de "servidores em transição" por ~2 horas é normal.

Conferir a propagação (PowerShell do Windows):
```powershell
# pergunta ao DNS do Google qual IP responde por esse nome; deve mostrar 98.95.107.180
nslookup bertcruz3d.com.br 8.8.8.8
nslookup www.bertcruz3d.com.br 8.8.8.8
```
O DNS padrão do seu PC pode demorar mais para atualizar (cache). O do Google serve de teste confiável.

## Parte 4 — Conectar ao servidor (PowerShell do Windows)
```powershell
# a chave só pode ser legível por você; o SSH recusa a chave se outras contas puderem lê-la
$k = "$env:USERPROFILE\.ssh\LightsailDefaultKey-us-east-1.pem"
icacls $k /inheritance:r                      # remove as permissões herdadas da pasta
icacls $k /grant:r "$($env:USERNAME):(R)"     # dá leitura (R) só ao seu usuário

# entra no servidor como usuário "ubuntu", usando a chave (-i)
ssh -i "$env:USERPROFILE\.ssh\LightsailDefaultKey-us-east-1.pem" ubuntu@98.95.107.180
```
Na primeira vez, responda `yes` (o SSH guarda a identidade do servidor). O prompt vira `ubuntu@ip-...$`: **a partir daqui os comandos rodam no servidor**. Para voltar ao Windows, digite `exit` **uma vez**.

## Parte 5 — Preparar o servidor (terminal do servidor)
```bash
# usa o horário de Brasília (o backup automático das 03:00 depende disso)
sudo timedatectl set-timezone America/Sao_Paulo

# atualiza a lista de pacotes e instala as correções do sistema
sudo apt update && sudo apt -y upgrade

# unzip (descompactar), gnupg (criptografar backups) e atualizações de segurança automáticas
sudo apt -y install unzip gnupg unattended-upgrades

# instala o Docker usando o script oficial
curl -fsSL https://get.docker.com | sudo sh

# permite ao usuário "ubuntu" usar o Docker sem sudo (vale só depois de sair e entrar de novo no SSH)
sudo usermod -aG docker $USER
```
Depois: `exit`, repita o `ssh` da Parte 4 e confira com `docker ps` (tabela vazia, sem erro de permissão).

```bash
# instala o Node.js 22 (os scripts de migração e de criação do admin rodam fora dos containers)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt -y install nodejs

# cria 2 GB de "memória extra" em disco (swap): folga para o build do Docker numa máquina de 4 GB
sudo fallocate -l 2G /swapfile       # reserva o arquivo
sudo chmod 600 /swapfile             # só o root pode ler
sudo mkswap /swapfile                # formata como swap
sudo swapon /swapfile                # ativa agora
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab   # ativa também nos próximos boots

# pasta onde ficará o sistema, pertencente ao seu usuário
sudo mkdir -p /opt/bertcruz3d && sudo chown $USER /opt/bertcruz3d

# confere tudo: Node v22.x, versão do Docker, nenhum container ainda e swap de 2 GB
node -v && docker --version && docker ps && free -h

# aplica o kernel novo instalado pelo upgrade; a conexão cai, espere 1 minuto e reconecte
sudo reboot
```

## Parte 6 — Baixar o código do GitHub
O repositório é **privado**, então o servidor precisa de uma credencial. Usamos uma *deploy key* **somente leitura**: o servidor lê o código mas não consegue alterar o repositório.
```bash
# cria um par de chaves SSH só para este fim (-N "" = sem senha, para uso automático)
ssh-keygen -t ed25519 -f ~/.ssh/bertcruz_deploy -N ""

# mostra a chave PÚBLICA (pode ser exibida e copiada; a privada nunca sai do servidor)
cat ~/.ssh/bertcruz_deploy.pub
```
No GitHub: repositório *BertCruz3d → Settings → Deploy keys → Add deploy key*. Título `bertcruz3d-servidor-aws`, cole a linha e **deixe desmarcado "Allow write access"**.

```bash
# clona usando a chave de leitura; accept-new aceita a identidade do GitHub na primeira vez
GIT_SSH_COMMAND="ssh -i ~/.ssh/bertcruz_deploy -o StrictHostKeyChecking=accept-new" \
  git clone git@github.com:Eder-souza-development/BertCruz3d.git /opt/bertcruz3d/app

cd /opt/bertcruz3d/app
# faz os próximos "git pull" usarem essa chave sem repetir o comando longo
git config core.sshCommand "ssh -i ~/.ssh/bertcruz_deploy"
```

## Parte 7 — Configurar e subir o sistema
```bash
# instala as dependências do projeto exatamente como estão no package-lock
npm ci

# cria o arquivo .env de produção: senhas do banco e segredos de sessão ALEATÓRIOS,
# endereço https://bertcruz3d.com.br e pastas de backup (permissão 600; se já existir, não sobrescreve)
scripts/linux/gen-env.sh bertcruz3d.com.br

# mostra o .env: COPIE o conteúdo para um cofre de senhas FORA do servidor
cat .env

# sobe tudo: banco -> migrations -> papel restrito do app -> aplicação + Caddy (HTTPS).
# O primeiro build do Docker leva vários minutos. O Caddy obtém o certificado sozinho (Let's Encrypt).
scripts/linux/start.sh

# confere os containers e a resposta HTTPS do domínio
scripts/linux/status.sh
```
Resultado: a Home abre em **https://bertcruz3d.com.br**.

## Parte 8 — Criar o administrador
```bash
cd /opt/bertcruz3d/app
# cria o usuário e o perfil ADMIN no banco; a senha é digitada no terminal (não aparece nem é gravada)
npm run admin:create -- --email SEU@EMAIL --name "Seu Nome"
```
Entre em **https://bertcruz3d.com.br/admin/login**. Senha esquecida: `npm run admin:reset-password -- --email SEU@EMAIL`.

---

## Rotina depois de no ar
| Tarefa | Comando (no servidor, em `/opt/bertcruz3d/app`) |
|---|---|
| Ver estado | `scripts/linux/status.sh` |
| Atualizar o sistema | no PC: `git push`; no servidor: `git pull` e `scripts/linux/update.sh` (faz backup antes) |
| Backup manual | `scripts/linux/backup.sh` |
| Ver logs | `docker compose logs --tail 100 bertcruz3d-app` (ou `caddy`, `db`) |
| Reiniciar um serviço | `docker compose restart bertcruz3d-app` |

**Nunca use** `docker compose down -v`: apaga os volumes (banco e imagens).

## Erros que encontramos no caminho
| Sintoma | Causa | Solução |
|---|---|---|
| `Permission denied (publickey)` ao conectar e `Identity file :USERPROFILE... not accessible` | O comando `ssh` foi digitado **dentro** do servidor, onde `$env:USERPROFILE` não existe | Digitar `exit` para voltar ao `PS C:\...>` e rodar o `ssh` ali |
| `scripts/linux/gen-env.sh: Permission denied` | Os `.sh` estavam sem permissão de execução no Git (criados no Windows) | Corrigido no repositório (`100755`); `git push` no PC e `git pull` no servidor |
| `git push` com erro 403 | O Windows usava credenciais de outra conta do GitHub | Apagar a credencial `git:https://github.com` no Gerenciador de Credenciais e entrar com a conta dona do repositório |
| `nslookup` sem resposta logo após criar o DNS | Domínio novo em "transição" no Registro.br | Esperar; testar com `nslookup ... 8.8.8.8` |

## O que ainda falta antes de usar dados reais
1. **Cópia dos backups fora do servidor** (S3, criptografada): [IMPLANTACAO-AWS.md](IMPLANTACAO-AWS.md), seção 6.
2. **Limite de tentativas de login persistente:** hoje fica na memória e zera quando o app reinicia.
3. Guardar o **`.env`** e a **chave `.pem`** em locais seguros, fora do servidor.
4. Apagar vendas de teste, se houver.
