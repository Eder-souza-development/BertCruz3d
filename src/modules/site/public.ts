// Dados públicos do site: junta as configurações do painel (banco) com os valores padrão de src/config/site.ts.
// Se o banco estiver indisponível, a página pública continua no ar com os valores padrão (nunca fica fora por causa disso).
import "server-only";
import { cache } from "react";
import { SITE } from "@/config/site";
import { prisma } from "@/lib/db/prisma";
import { isProductionUrl, siteUrl, type PublicSite } from "@/lib/seo";

export const DEFAULT_TITLE = `${SITE.name} | Impressão 3D personalizada`;
export const DEFAULT_DESCRIPTION =
  "A BertCruz3D é especializada em impressão 3D personalizada. Transformamos ideias em peças e objetos físicos, feitos sob medida e com cuidado no acabamento.";

/** Uma consulta por requisição (React cache): metadados e página compartilham o resultado. */
export const getPublicSite = cache(async (): Promise<PublicSite> => {
  const url = siteUrl();
  let s: Awaited<ReturnType<typeof prisma.siteSettings.findFirst>> = null;
  try { s = await prisma.siteSettings.findFirst(); } catch { console.error("[site] não foi possível ler as configurações; usando os padrões"); }
  const c = SITE.contact;
  return {
    name: s?.companyName ?? SITE.name,
    title: s?.siteTitle ?? DEFAULT_TITLE,
    description: s?.siteDescription ?? DEFAULT_DESCRIPTION,
    url,
    logoUrl: `${url}/logo.png`,
    // Os campos de contato do código (config/site.ts) continuam valendo quando o painel não define nada.
    whatsapp: s?.whatsapp ?? (c.whatsapp.replace(/\D/g, "") || null),
    email: s?.email ?? (c.email || null),
    instagram: s?.instagram ?? (c.instagram.replace(/^@/, "") || null),
    facebookUrl: s?.facebookUrl ?? null,
    city: s?.city ?? (c.city || null),
    state: s?.state ?? null,
    serviceRegion: s?.serviceRegion ?? null,
    businessHours: s?.businessHours ?? null,
    googleBusinessUrl: s?.googleBusinessUrl ?? null,
    googleSiteVerification: s?.googleSiteVerification ?? null,
    ga4Id: s?.ga4MeasurementId ?? null,
    indexable: isProductionUrl(url),
  };
});
