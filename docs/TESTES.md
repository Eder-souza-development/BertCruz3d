# Testes e limitações

## Resultados (última execução completa)
| Camada | Resultado |
|---|---|
| `tsc --noEmit`, `eslint` | sem erros |
| Vitest (unitários + banco real): precificação, vendas, imagens, dashboard, backup (agenda, política, retenção, compatibilidade), schema/constraints | **116 de 116** |
| Playwright (ponta a ponta contra o Docker): auth, layout, calculadora, vendas, imagens (API e interface), dashboard, backup, escopo | **66 de 66** (o teste do histórico da calculadora é intermitente; há `retries: 1`) |

Também executado manualmente (Windows/Docker): `setup.ps1`, `restart.ps1`, `docker compose down` + `up --build` (dados idênticos antes/depois), `backup.ps1`, `restore.ps1 -Testar`, restauração real com alteração marcada (revertida).

## O que **não** foi testado
- Instalação limpa em outra máquina e `docker compose build --no-cache` do zero.
- Suspensão/hibernação reais do Windows (a lógica de recuperação de horário perdido tem testes unitários e foi observada na primeira execução).
- Restauração em um segundo ambiente Supabase completo; login do administrador no ambiente restaurado.
- Acessibilidade formal (leitor de tela), outros navegadores além do Chromium, celulares reais (testado viewport 375 px).
- Carga/volumes grandes (sistema de um único usuário).

## Limitações conhecidas
- Sem criptografia de backups e sem HTTPS (ver docs/SEGURANCA.md).
- Portas do Supabase CLI (54321–54324) ficam publicadas em todas as interfaces; o prompt pede apenas local. Ajuste a rede/firewall ou o CLI antes de usar em rede compartilhada.
- Navegar pelo menu lateral não aciona o aviso de "alterações não salvas" (só fechar a aba e Cancelar/Limpar).
- Venda inexistente devolve a página "não encontrada" com HTTP 200 (streaming do Next).
- No Chromium em inglês o campo de data aparece como mm/dd/aaaa.
- Objetos órfãos no Storage (falha após upload) só são registrados em log; não há script de reconciliação.
- Testes e2e criam vendas e backups manuais de teste; use um administrador de teste e limpe os dados antes do uso real.
