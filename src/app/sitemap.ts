// sitemap.xml: lista só páginas públicas, indexáveis e canônicas. Hoje existe uma: a Home.
// Painel, login, APIs e qualquer área interna NUNCA entram. Fora de produção (localhost/IP/http) o sitemap fica vazio.
// Sem "lastModified" de propósito: uma data inventada prejudica a confiança do Google; só entra quando houver data real da página.
import type { MetadataRoute } from "next";
import { isProductionUrl, siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const url = siteUrl();
  if (!isProductionUrl(url)) return [];
  return [{ url: `${url}/`, changeFrequency: "monthly", priority: 1 }];
}
