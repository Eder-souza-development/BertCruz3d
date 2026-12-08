# SEO e visibilidade no Google

Este documento descreve o que o sistema já faz para aparecer bem no Google e o que **você** precisa fazer
(o sistema não tem como verificar nada disso por você).

## O que é público e o que é privado

- **Público (indexável):** somente a página inicial `/`. O sistema é interno; não existe loja, catálogo nem páginas de produto
  (fora do escopo), portanto **não há** dados estruturados de Product/Offer/BreadcrumbList.
- **Privado:** `/admin/*` e `/api/*`. Recebem `noindex` (meta + cabeçalho `X-Robots-Tag`), estão no `Disallow` do `robots.txt`
  e **continuam exigindo login**. O `robots.txt` não é mecanismo de segurança; a proteção real é a autenticação.

## O que foi implementado

| Item | Onde |
|---|---|
| Título, descrição, canonical, Open Graph, Twitter Card, `lang="pt-BR"` | `src/app/layout.tsx` |
| `robots.txt` e `sitemap.xml` dinâmicos | `src/app/robots.ts`, `src/app/sitemap.ts` |
| JSON-LD (Organization, WebSite e LocalBusiness só se houver cidade/contato reais) | `src/lib/seo.ts`, `src/app/page.tsx` |
| Painel **SEO e Marketing** (`/admin/seo`) | `src/components/site/site-settings-form.tsx`, `/api/settings/site` |
| Google Analytics 4 opcional, só após consentimento | `src/components/analytics/google-analytics.tsx` |
| Imagens AVIF/WebP, cache longo para estáticos | `next.config.ts` |
| Tabela `site_settings` (migration `20261208000000_site_settings`) | `prisma/` |

Regras de segurança do SEO: fora de produção (localhost, IP, http, `.local`) o `robots.txt` bloqueia tudo e o sitemap fica vazio,
para nunca indexar um ambiente de teste. Nada é inventado: telefone, e-mail, cidade e redes só aparecem se você preencher.
Não há `meta keywords`. Palavras-chave aparecem naturalmente no texto.

## Passo a passo no Google (a fazer por você)

1. Preencha **SEO e Marketing** no painel (nome, título, descrição, WhatsApp, e-mail, Instagram, cidade/UF, horário).
   Só informe dados verdadeiros.
2. Confirme que `NEXT_PUBLIC_APP_URL=https://bertcruz3d.com.br` está no `.env` do servidor (sem isso o site se trata como não produção).
3. Abra <https://search.google.com/search-console> → **Adicionar propriedade** → *Prefixo do URL* `https://bertcruz3d.com.br/`.
4. Escolha verificação por **tag HTML**, copie o código e cole no painel em *Código de verificação do Search Console*; salve; volte ao Search Console e clique **Verificar**.
5. Em **Sitemaps**, envie `sitemap.xml`.
6. Em **Inspeção de URL**, cole `https://bertcruz3d.com.br/` e clique **Solicitar indexação**.
7. Acompanhe em **Páginas** (cobertura) e **Desempenho**. A indexação leva de dias a semanas; não há garantia de posição.
8. Teste a página em <https://pagespeed.web.dev> e em <https://search.google.com/test/rich-results>.

## Google Analytics 4 (opcional, LGPD)

- Informe o ID `G-XXXXXXXXXX` no painel. Sem ID, nada é carregado.
- O script **só carrega depois que o visitante clica em Aceitar** no aviso de cookies; "Recusar" nunca carrega. A escolha fica no navegador e pode ser alterada em *Preferências de cookies*.
- O sistema não envia dados pessoais (nome, e-mail, telefone) ao Analytics.
- **Pendente:** página de Política de Privacidade (o texto jurídico deve ser fornecido por você/seu advogado).

## Medições (Lighthouse local, build de produção, mobile)

| | Antes | Depois |
|---|---|---|
| Desempenho | 88 | 86 (varia entre execuções; LCP 3,4 s → 0,9 s) |
| Acessibilidade | 94 | 96 |
| Boas práticas | 100 | 100 |
| SEO | 100 | 69* |

\* Em localhost a página é `noindex` de propósito (audit `is-crawlable`); é o único item abaixo de 100. Em produção com HTTPS e domínio real
essa checagem passa. Meça de novo em <https://pagespeed.web.dev> depois do deploy.

## Limites conhecidos

- Logotipo, favicon e imagem de compartilhamento são arquivos em `public/` (não há upload pelo painel). Recomenda-se uma imagem 1200×630 para o Open Graph.
- Sem Content-Security-Policy configurada.
- Nova migration: backups feitos **antes** dela só restauram com a versão anterior do código (ver `BACKUP-RESTAURACAO.md`).
