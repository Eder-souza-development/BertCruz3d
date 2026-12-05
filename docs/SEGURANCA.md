# Segurança

## Modelo
- **Um administrador.** Login por e-mail e senha (Supabase Auth). A autorização é **no servidor**: toda página e API chama `auth.getUser()` e exige um perfil `ADMIN`; o `proxy` do Next é apenas otimização.
- **Sem cadastro público**, sem papéis adicionais. Recuperação de senha por e-mail (PKCE), com limite de tentativas; login limita 5 falhas/15 min.
- **CSRF:** operações de escrita verificam o cabeçalho `Origin`. Respostas de `/admin` e `/api` usam `Cache-Control: no-store`.
- **Banco:** a aplicação conecta com o papel `bertcruz_app` (sem DELETE em vendas, configuração e perfis; sem superusuário). RLS ativa; `anon`/`authenticated` sem acesso ao schema `app`. Regras de integridade (status, limite de 5 imagens, imagem principal única, singleton de preço) também no PostgreSQL.
- **Imagens:** bucket **privado**; validação por tamanho, extensão, MIME, assinatura e decodificação completa (sharp); **recodificação** remove EXIF e conteúdo embutido; URLs assinadas de 5 min.
- **Portas:** a aplicação publica apenas em `127.0.0.1:3000`. O backup-worker não publica portas, não monta o socket Docker, roda sem privilégios (`cap_drop: ALL`, `no-new-privileges`) e recebe apenas as credenciais de que precisa (banco administrativo e chave do Storage), não o `.env` inteiro.
- **Backups:** download só autenticado e por nome validado (sem caminhos); extração rejeita links, caminhos absolutos/`..` e expansão excessiva; restauração exige confirmação digitada.

## Segredos
`.env` (chaves do Supabase, senhas) e `BACKUP_*` **nunca** vão para o Git (já no `.gitignore`) nem para o ZIP de entrega. Não há senhas em logs. Guarde uma cópia do `.env` num local seguro **separado dos backups** (cofre de senhas); sem ele, recuperar um ambiente é mais difícil.

## Criptografia dos backups — **decisão pendente**
Backups contêm dados sensíveis (vendas, hashes de senha). **Ainda não são criptografados.** Antes de usar dados reais, escolha:
1. **BitLocker** no disco/pasta de backups e no HD externo (recomendado: simples, sem mudar o sistema; a chave de recuperação deve ficar em outro lugar);
2. criptografia por arquivo (ex.: `age`/7-Zip AES) integrada ao worker — exige definir onde guardar a chave (nunca junto aos backups).
Também ainda não há HTTPS (uso local em `localhost`). Hospedagem e domínio só após aprovação.

## Boas práticas
Use uma senha forte e exclusiva; não compartilhe o computador sem bloqueio de tela; mantenha Windows e Docker atualizados; faça cópia externa dos backups; não exponha as portas 54321–54324 à rede (o Supabase CLI as publica em todas as interfaces — veja "Limitações"); teste a restauração periodicamente.
