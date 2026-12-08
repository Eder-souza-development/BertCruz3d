// Funções puras de SEO e marketing: endereço oficial do site, normalização dos contatos e do Google,
// e geração dos dados estruturados (JSON-LD). Sem "server-only" e sem banco: roda no painel (validação) e no servidor.

/** Endereço oficial do site (a mesma variável usada na proteção CSRF e nos cookies). Sem barra no final. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

/** Só endereços https de um domínio real são "de produção": localhost e IPs nunca entram em sitemap nem são indexáveis. */
export function isProductionUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const h = u.hostname;
    return u.protocol === "https:" && h.includes(".") && h !== "localhost" && !/^\d{1,3}(\.\d{1,3}){3}$/.test(h) && !h.endsWith(".local");
  } catch { return false; }
}

/** "(11) 99999-9999", "+55 11 99999-9999" ou "5511999999999" -> "5511999999999" (só dígitos, com DDI 55). null se inválido. */
export function normalizeWhatsapp(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return `55${d}`; // DDD + número, sem DDI
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return d;
  return null;
}

export const whatsappUrl = (digits: string) => `https://wa.me/${digits}`;

/** "5511999999999" -> "(11) 99999-9999" (para exibir). Outros formatos voltam como vieram, com "+". */
export function formatWhatsapp(digits: string): string {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(digits);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : `+${digits}`;
}

/** "@usuario", "usuario" ou "https://instagram.com/usuario/" -> "usuario". null se inválido. */
export function normalizeInstagram(raw: string): string | null {
  let s = raw.trim();
  const m = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#\s]+)/i.exec(s);
  if (m) s = m[1];
  s = s.replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : null;
}

const hostIn = (hosts: RegExp) => (raw: string): string | null => {
  let s = raw.trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password || u.port) return null;
  if (!hosts.test(u.hostname.toLowerCase())) return null;
  u.protocol = "https:";
  const out = u.toString();
  return out.length <= 500 ? out : null;
};

/** Facebook: só facebook.com / fb.com (e subdomínios). */
export const normalizeFacebookUrl = hostIn(/^(?:[a-z0-9-]+\.)*(?:facebook\.com|fb\.com)$/);
/** Perfil da Empresa no Google: google.com, g.page, goo.gl e maps.app.goo.gl. */
export const normalizeGoogleBusinessUrl = hostIn(/^(?:[a-z0-9-]+\.)*(?:google\.com|google\.com\.br|g\.page|goo\.gl)$/);

/** "g-abc123xyz" -> "G-ABC123XYZ". null se não for um ID de medição do GA4. */
export function normalizeGa4(raw: string): string | null {
  const s = raw.trim().toUpperCase();
  return /^G-[A-Z0-9]{6,14}$/.test(s) ? s : null;
}

/** Aceita só o código ou a meta tag inteira colada do Search Console; devolve apenas o código. null se inválido. */
export function normalizeSiteVerification(raw: string): string | null {
  const s = raw.trim();
  const m = /content\s*=\s*["']([^"']+)["']/i.exec(s);
  const token = m ? m[1] : s;
  return /^[A-Za-z0-9_-]{20,100}$/.test(token) ? token : null;
}

/** Tudo que a página pública precisa saber do site (configurações do painel + valores padrão do código). */
export type PublicSite = {
  name: string; title: string; description: string; url: string; logoUrl: string;
  whatsapp: string | null; email: string | null; instagram: string | null; facebookUrl: string | null;
  city: string | null; state: string | null; serviceRegion: string | null; businessHours: string | null;
  googleBusinessUrl: string | null; googleSiteVerification: string | null; ga4Id: string | null;
  /** false em localhost/IP/http: o robots.txt bloqueia tudo e o sitemap fica vazio. */
  indexable: boolean;
};

/** Dados estruturados (schema.org) da Home, só com informação real: nada de avaliações, preços ou endereços inventados. */
export function buildJsonLd(s: PublicSite): Record<string, unknown>[] {
  const sameAs = [s.instagram ? `https://www.instagram.com/${s.instagram}/` : null, s.facebookUrl, s.googleBusinessUrl].filter(Boolean) as string[];
  const contactPoints = [
    s.whatsapp ? { "@type": "ContactPoint", contactType: "customer service", telephone: `+${s.whatsapp}`, availableLanguage: "pt-BR" } : null,
    s.email ? { "@type": "ContactPoint", contactType: "customer service", email: s.email, availableLanguage: "pt-BR" } : null,
  ].filter(Boolean);
  const organization: Record<string, unknown> = {
    "@context": "https://schema.org", "@type": "Organization", "@id": `${s.url}/#organization`,
    name: s.name, url: s.url, logo: s.logoUrl, description: s.description,
    ...(sameAs.length ? { sameAs } : {}),
    ...(contactPoints.length ? { contactPoint: contactPoints } : {}),
  };
  const website = { "@context": "https://schema.org", "@type": "WebSite", "@id": `${s.url}/#website`, name: s.name, url: s.url, inLanguage: "pt-BR", publisher: { "@id": `${s.url}/#organization` } };
  const out: Record<string, unknown>[] = [organization, website];
  // Negócio local só quando houver cidade cadastrada (informação real informada pelo dono).
  if (s.city) {
    out.push({
      "@context": "https://schema.org", "@type": "LocalBusiness", "@id": `${s.url}/#localbusiness`,
      name: s.name, url: s.url, image: s.logoUrl,
      address: { "@type": "PostalAddress", addressLocality: s.city, ...(s.state ? { addressRegion: s.state } : {}), addressCountry: "BR" },
      areaServed: s.serviceRegion ?? s.city,
      ...(s.whatsapp ? { telephone: `+${s.whatsapp}` } : {}),
      ...(s.email ? { email: s.email } : {}),
      ...(s.googleBusinessUrl ? { hasMap: s.googleBusinessUrl } : {}),
      ...(sameAs.length ? { sameAs } : {}),
    });
  }
  return out;
}

/** JSON para <script type="application/ld+json">: troca "<" para impedir que um texto feche a tag (XSS). */
export const jsonLdString = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
