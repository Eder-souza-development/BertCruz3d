# Testes e limitações

## Resultados (última execução completa)
| Camada | Resultado |
|---|---|
| `tsc --noEmit`, `eslint` | sem erros |
| Vitest (unitários + banco real): precificação, vendas, imagens, dashboard, backup (agenda, política, retenção, compatibilidade), schema/constraints | **128 de 128** |
| Playwright (ponta a ponta contra o Docker): auth, layout, calculadora, vendas, imagens (API e interface), dashboard, backup, escopo | **70 de 70** (o teste do histórico da calculadora é intermitente; há `retries: 1`) |

Link do MakerWorld na venda (dezembro/2026): validação unitária, CHECK no banco, API e telas (formulário e detalhes) cobertos; suíte completa executada depois da mudança.

Após a troca do Supabase pelo Better Auth, também executado: suíte completa e, depois, login e imagens (auth, images-api, images-ui) com o Supabase PARADO, backup real, restauração real (banco + imagens, com arquivo apagado e arquivo órfão), e `restore verify`. Antes (Windows/Docker): `setup.ps1`, `restart.ps1`, `docker compose down` + `up --build` (dados idênticos antes/depois), `backup.ps1`, `restore.ps1 -Testar`, restauração real com alteração marcada (revertida).

## O que **não** foi testado
- Instalação limpa em outra máquina e `docker compose build --no-cache` do zero.
- Suspensão/hibernação reais do Windows (a lógica de recuperação de horário perdido tem testes unitários e foi observada na primeira execução).
- Restauração numa segunda máquina; login do administrador no ambiente restaurado.
- Acessibilidade formal (leitor de tela), outros navegadores além do Chromium, celulares reais (testado viewport 375 px).
- Carga/volumes grandes (sistema de um único usuário).

## Limitações conhecidas
- Sem criptografia de backups e sem HTTPS (ver docs/SEGURANCA.md).
- O limite de tentativas de login fica na memória da aplicação (reiniciar o container zera a contagem).
- Sem recuperação de senha por e-mail (decisão: um único administrador; usa-se `npm run admin:reset-password`).
- Navegar pelo menu lateral não aciona o aviso de "alterações não salvas" (só fechar a aba e Cancelar/Limpar).
- Venda inexistente devolve a página "não encontrada" com HTTP 200 (streaming do Next).
- No Chromium em inglês o campo de data aparece como mm/dd/aaaa.
- Arquivos órfãos na pasta de imagens (falha após gravar o arquivo) só são registrados em log; não há script de reconciliação.
- Testes e2e criam vendas e backups manuais de teste; use um administrador de teste e limpe os dados antes do uso real.
