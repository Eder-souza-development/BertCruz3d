# Segurança

## Modelo
- **Um administrador.** Login por e-mail e senha (Better Auth; hash scrypt no banco; cookie de sessão `httpOnly`, `SameSite=Lax`, `Secure` quando o endereço for HTTPS). A autorização é **no servidor**: toda página e API valida a sessão no banco e exige um perfil `ADMIN`; o `proxy` do Next é apenas otimização. Quem não tem perfil `ADMIN` nem chega a receber sessão.
- **Sem cadastro público**, sem papéis adicionais, sem rotas HTTP do Better Auth (só chamadas de servidor). **Sem recuperação por e-mail:** a senha é redefinida por quem tem acesso ao servidor (`npm run admin:reset-password`), o que também encerra as sessões. O login limita 5 falhas/15 min (limite em memória: reiniciar o app zera a contagem).
- **CSRF:** operações de escrita verificam o cabeçalho `Origin`. Respostas de `/admin` e `/api` usam `Cache-Control: no-store`.
- **Banco:** a aplicação conecta com o papel `bertcruz_app` (sem DELETE em vendas, configuração e perfis; sem superusuário). RLS ativa nas tabelas de negócio; `PUBLIC` sem acesso ao schema `app`; sem DELETE em usuários. A porta do banco é publicada só em `127.0.0.1:5433`. Regras de integridade (status, limite de 5 imagens, imagem principal única, singleton de preço) também no PostgreSQL.
- **Imagens:** pasta **privada** (volume Docker, nunca servida diretamente); validação por tamanho, extensão, MIME, assinatura e decodificação completa (sharp); **recodificação** remove EXIF e conteúdo embutido; URLs assinadas (HMAC-SHA256, 5 min) com caminho restrito a `orders/<id>/<id>.<ext>`, `nosniff` e `no-store`; qualquer falha responde 404 genérico.
- **Portas:** a aplicação publica apenas em `127.0.0.1:3000`. O backup-worker não publica portas, não monta o socket Docker, roda sem privilégios (`cap_drop: ALL`, `no-new-privileges`) e recebe apenas o que precisa (banco administrativo e o volume de imagens), não o `.env` inteiro.
- **Backups:** download só autenticado e por nome validado (sem caminhos); extração rejeita links, caminhos absolutos/`..` e expansão excessiva; restauração exige confirmação digitada.

## Segredos
`.env` (senhas do banco, `BETTER_AUTH_SECRET`, `STORAGE_SIGNING_SECRET`) e `BACKUP_*` **nunca** vão para o Git (já no `.gitignore`) nem para o ZIP de entrega. Não há senhas em logs. Guarde uma cópia do `.env` num local seguro **separado dos backups** (cofre de senhas); sem ele, recuperar um ambiente é mais difícil.

## Criptografia dos backups — **decisão pendente**
Backups contêm dados sensíveis (vendas, hashes de senha). **Ainda não são criptografados.** Antes de usar dados reais, escolha:
1. **BitLocker** no disco/pasta de backups e no HD externo (recomendado: simples, sem mudar o sistema; a chave de recuperação deve ficar em outro lugar);
2. criptografia por arquivo (ex.: `age`/7-Zip AES) integrada ao worker — exige definir onde guardar a chave (nunca junto aos backups).
No servidor da AWS, a cópia enviada ao S3 é criptografada com GPG (AES-256) antes de sair (ver docs/IMPLANTACAO-AWS.md); os arquivos no disco do servidor continuam sem criptografia.
HTTPS: em uso local não há (`localhost`); na implantação AWS o Caddy fornece HTTPS e HSTS (ainda não executado num servidor real).

## Boas práticas
Use uma senha forte e exclusiva; não compartilhe o computador sem bloqueio de tela; mantenha Windows e Docker atualizados; faça cópia externa dos backups; as únicas portas publicadas são `127.0.0.1:3000` (app) e `127.0.0.1:5433` (banco), nunca na rede; teste a restauração periodicamente.
