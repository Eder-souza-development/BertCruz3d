# Implantação na AWS (Lightsail) — bertcruz3d.com.br

> **Estado:** os arquivos de implantação (Caddy, `docker-compose.prod.yml`, scripts `scripts/linux/*.sh`) foram escritos e validados em sintaxe (Compose e Caddyfile), mas **ainda não foram executados num servidor real**. O primeiro deploy deve ser acompanhado e, se algo falhar, corrigido aqui.

## Visão geral
Uma instância Lightsail (Ubuntu 24.04, 4 GB) roda os mesmos containers do ambiente local, mais o **Caddy**, que atende as portas 80/443, emite o certificado HTTPS sozinho e repassa ao app. O app (`127.0.0.1:3000`) e o banco (`127.0.0.1:5433`) nunca ficam expostos à internet.

## 1. No console da AWS (somente você pode fazer)
1. **Lightsail → Criar instância**: Linux/Unix, *OS only* → **Ubuntu 24.04 LTS**, plano de **4 GB** (US$ 24/mês). Baixe a chave SSH (`.pem`) e guarde-a; sem ela você perde o acesso.
2. **Rede → IP estático**: crie e anexe à instância (o IP não muda ao reiniciar).
3. **Rede → Firewall IPv4** da instância: deixe **22** (SSH; restrinja ao seu IP se ele for fixo), **80** e **443**. Remova qualquer outra porta.
4. **Snapshots automáticos**: ative (horário de madrugada). Protege contra falha do disco da instância.
5. **DNS** (onde o domínio foi registrado, ou na zona DNS do Lightsail): registros **A** `bertcruz3d.com.br` e `www.bertcruz3d.com.br` apontando para o IP estático. Aguarde propagar (`nslookup bertcruz3d.com.br`). **O HTTPS só é emitido depois que o DNS apontar para o servidor.**

## 2. Preparar o servidor [SSH no servidor]
```
ssh -i chave.pem ubuntu@IP_ESTATICO
sudo timedatectl set-timezone America/Sao_Paulo
sudo apt update && sudo apt -y upgrade
sudo apt -y install unzip gnupg unattended-upgrades
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER            # saia e entre de novo no SSH
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt -y install nodejs
# memoria extra para o build (4 GB bastam, isto e folga)
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
sudo mkdir -p /opt/bertcruz3d && sudo chown $USER /opt/bertcruz3d
```

## 3. Enviar o projeto [PowerShell no seu PC → servidor]
Gere o ZIP limpo (sem `.env`): `git archive --format=zip -o BertCruz3D.zip HEAD` e envie:
```
scp -i chave.pem BertCruz3D.zip ubuntu@IP_ESTATICO:/opt/bertcruz3d/
```
No servidor:
```
cd /opt/bertcruz3d && mkdir -p app && unzip -o BertCruz3D.zip -d app && cd app
npm ci
scripts/linux/gen-env.sh bertcruz3d.com.br     # cria o .env com segredos aleatorios (permissao 600)
```
**Copie o conteúdo do `.env` para um cofre de senhas fora do servidor** (`cat .env`). Sem ele, recuperar o ambiente é mais difícil.

## 4. Subir
```
scripts/linux/start.sh
scripts/linux/status.sh
```
`start.sh` cria as pastas de backup, sobe o banco, aplica as migrations, cria o papel do app, constrói e sobe app e Caddy. Na primeira vez o Caddy leva alguns segundos para obter o certificado; abra <https://bertcruz3d.com.br>.

## 5. Criar o administrador (no servidor)
```
npm run admin:create -- --email SEU@EMAIL --name "Seu Nome"
```
A senha é digitada no terminal (use uma forte e exclusiva). Esquecida? `npm run admin:reset-password -- --email SEU@EMAIL`.

## 6. Backups
- Automáticos às 03:00 (America/Sao_Paulo) em `/opt/bertcruz3d/backups`, como no ambiente local. Manual: `scripts/linux/backup.sh`. Teste: `scripts/linux/restore.sh NOME.tar.gz --testar`.
- **Cópia fora do servidor (obrigatória na prática):** um backup no mesmo disco não protege contra a perda da instância.
  1. Console AWS → **S3**: crie um bucket **privado** (bloqueio de acesso público ativo) e uma regra de ciclo de vida que apague objetos com mais de ~60 dias.
  2. **IAM**: crie um usuário só para isso, com permissão apenas de `s3:PutObject` nesse bucket. Rode `aws configure` no servidor com a chave dele (instale: `sudo snap install aws-cli --classic`).
  3. Crie a frase de criptografia: `openssl rand -base64 32 | sudo tee /opt/bertcruz3d/offsite.pass && sudo chown $USER /opt/bertcruz3d/offsite.pass && chmod 600 /opt/bertcruz3d/offsite.pass`. **Guarde a frase também no cofre de senhas; sem ela os backups do S3 não abrem.**
  4. No `.env`, descomente `OFFSITE_S3_URI` e `OFFSITE_GPG_PASSFILE`.
  5. Agende: `crontab -e` → `15 4 * * * /opt/bertcruz3d/app/scripts/linux/offsite-backup.sh >> $HOME/offsite.log 2>&1`.
  6. Para restaurar de lá: baixe o `.gpg`, `gpg --decrypt arquivo.gpg > arquivo.tar.gz`, copie para `/opt/bertcruz3d/backups/manual/` e use o `restore.sh`.
- Com a permissão só de gravação, quem roubar a chave IAM não consegue ler nem apagar os backups.

## 7. Atualizações
Com o código no GitHub: no PC `git push`; no servidor `cd /opt/bertcruz3d/app && git pull && scripts/linux/update.sh` (faz backup antes, aplica migrations e reconstrói). Para isso acontecer **sozinho** a cada push, com testes antes, veja [DEPLOY-AUTOMATICO.md](DEPLOY-AUTOMATICO.md). Nunca use `docker compose down -v`.

## 8. Cuidados
- O certificado fica no volume `caddy-data`; não o apague (a Let's Encrypt limita emissões por semana).
- Limite de tentativas de login (5/15 min) fica **em memória** do app e vale por IP real (o Caddy repassa o IP). Reiniciar o app zera a contagem.
- Não há CSP (política de conteúdo) configurada; os demais cabeçalhos de segurança estão no `deploy/Caddyfile`.
- Atualizações do Ubuntu: `unattended-upgrades` aplica correções de segurança; reinicie o servidor de vez em quando (`sudo reboot`; os containers voltam sozinhos).
- Custos: instância US$ 24/mês; S3 e snapshots, centavos a poucos dólares conforme o volume.
