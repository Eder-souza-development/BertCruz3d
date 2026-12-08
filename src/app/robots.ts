// robots.txt gerado em tempo de execução (precisa ler o endereço do servidor, que não existe na hora do build).
// Produção (https + domínio real): libera o site, pede para não rastrear /admin e /api e informa o sitemap.
// Qualquer outro endereço (localhost, IP, http): bloqueia tudo, para ambientes de teste nunca irem para o Google.
// IMPORTANTE: robots.txt NÃO é segurança. A proteção real do painel é o login no servidor; /admin e /api também enviam "noindex".
import type { MetadataRoute } from "next";
import { isProductionUrl, siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const url = siteUrl();
  if (!isProductionUrl(url)) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin/", "/api/"] }, sitemap: `${url}/sitemap.xml` };
}
