// Testes das funções puras de SEO (normalização de contatos e do Google, JSON-LD, robots e sitemap) e da validação do painel.
import { afterEach, describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import {
  buildJsonLd, formatWhatsapp, isProductionUrl, jsonLdString, normalizeFacebookUrl, normalizeGa4, normalizeGoogleBusinessUrl,
  normalizeInstagram, normalizeSiteVerification, normalizeWhatsapp, siteUrl, whatsappUrl, type PublicSite,
} from "@/lib/seo";
import { siteSettingsSchema } from "@/modules/site/schemas";

const ORIGINAL = process.env.NEXT_PUBLIC_APP_URL;
afterEach(() => { if (ORIGINAL === undefined) delete process.env.NEXT_PUBLIC_APP_URL; else process.env.NEXT_PUBLIC_APP_URL = ORIGINAL; });

describe("endereco do site", () => {
  it("so https em dominio real e de producao", () => {
    expect(isProductionUrl("https://bertcruz3d.com.br")).toBe(true);
    for (const u of ["http://bertcruz3d.com.br", "http://localhost:3000", "https://localhost", "https://127.0.0.1", "https://98.95.107.180", "https://servidor.local", "texto"]) expect(isProductionUrl(u), u).toBe(false);
  });
  it("siteUrl usa a variavel e remove a barra final", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://bertcruz3d.com.br/";
    expect(siteUrl()).toBe("https://bertcruz3d.com.br");
    delete process.env.NEXT_PUBLIC_APP_URL;
    expect(siteUrl()).toBe("http://localhost:3000");
  });
});

describe("robots.txt e sitemap.xml", () => {
  it("producao: libera, bloqueia /admin e /api e aponta o sitemap", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://bertcruz3d.com.br";
    const r = robots();
    expect(r.rules).toEqual({ userAgent: "*", allow: "/", disallow: ["/admin/", "/api/"] });
    expect(r.sitemap).toBe("https://bertcruz3d.com.br/sitemap.xml");
    expect(sitemap()).toEqual([{ url: "https://bertcruz3d.com.br/", changeFrequency: "monthly", priority: 1 }]);
  });
  it("fora de producao: bloqueia tudo e o sitemap fica vazio (nunca localhost no Google)", () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
    expect(robots().sitemap).toBeUndefined();
    expect(sitemap()).toEqual([]);
  });
  it("o sitemap nunca contem areas privadas", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://bertcruz3d.com.br";
    for (const e of sitemap()) expect(e.url).not.toMatch(/admin|api|login|dashboard|vendas|calculadora|configuracoes/);
  });
});

describe("normalizacao de contatos", () => {
  it("WhatsApp: aceita formatos comuns e guarda so digitos com 55", () => {
    expect(normalizeWhatsapp("(11) 99999-9999")).toBe("5511999999999");
    expect(normalizeWhatsapp("+55 11 99999-9999")).toBe("5511999999999");
    expect(normalizeWhatsapp("11 3333-4444")).toBe("551133334444");
    for (const v of ["", "123", "99999-9999", "+1 415 555 2671 99", "abc"]) expect(normalizeWhatsapp(v), v).toBeNull();
    expect(whatsappUrl("5511999999999")).toBe("https://wa.me/5511999999999");
    expect(formatWhatsapp("5511999999999")).toBe("(11) 99999-9999");
    expect(formatWhatsapp("551133334444")).toBe("(11) 3333-4444");
  });
  it("Instagram: usuario, @usuario ou link; recusa o resto", () => {
    for (const v of ["bertcruz3d", "@bertcruz3d", "https://www.instagram.com/bertcruz3d/", "instagram.com/bertcruz3d?igsh=x"]) expect(normalizeInstagram(v), v).toBe("bertcruz3d");
    for (const v of ["com espaco", "https://evil.com/bertcruz3d", "a".repeat(31), ""]) expect(normalizeInstagram(v), v).toBeNull();
  });
  it("Facebook e Perfil da Empresa: so dominios esperados, sempre https", () => {
    expect(normalizeFacebookUrl("facebook.com/bertcruz3d")).toBe("https://facebook.com/bertcruz3d");
    expect(normalizeFacebookUrl("http://www.facebook.com/x")).toBe("https://www.facebook.com/x");
    expect(normalizeFacebookUrl("https://evilfacebook.com/x")).toBeNull();
    expect(normalizeFacebookUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeGoogleBusinessUrl("https://g.page/bertcruz3d")).toBe("https://g.page/bertcruz3d");
    expect(normalizeGoogleBusinessUrl("https://www.google.com/maps/place/x")).toContain("https://www.google.com/maps/place/x");
    expect(normalizeGoogleBusinessUrl("https://google.com.evil.com/x")).toBeNull();
  });
});

describe("codigos do Google", () => {
  it("GA4: formato G-XXXXXXXXXX (aceita minusculas)", () => {
    expect(normalizeGa4("g-abc123xyz9")).toBe("G-ABC123XYZ9");
    for (const v of ["UA-1234-1", "G-12", "G-abc 123", "", "G-ABC123XYZ9'); alert(1);//"]) expect(normalizeGa4(v), v).toBeNull();
  });
  it("Search Console: aceita o codigo ou a meta tag inteira", () => {
    const token = "abcdefghijklmnopqrstuvwxyz0123456789-_";
    expect(normalizeSiteVerification(token)).toBe(token);
    expect(normalizeSiteVerification(`<meta name="google-site-verification" content="${token}" />`)).toBe(token);
    for (const v of ["curto", "tem espaco no meio de um codigo longo demais", `<meta content="x">`, ""]) expect(normalizeSiteVerification(v), v).toBeNull();
  });
});

const site = (over: Partial<PublicSite> = {}): PublicSite => ({
  name: "BertCruz3D", title: "t", description: "d", url: "https://bertcruz3d.com.br", logoUrl: "https://bertcruz3d.com.br/logo.png",
  whatsapp: null, email: null, instagram: null, facebookUrl: null, city: null, state: null, serviceRegion: null, businessHours: null,
  googleBusinessUrl: null, googleSiteVerification: null, ga4Id: null, indexable: true, ...over,
});

describe("dados estruturados (JSON-LD)", () => {
  it("sem dados cadastrados: so Organization e WebSite, sem contato nem negocio local", () => {
    const ld = buildJsonLd(site());
    expect(ld.map((x) => x["@type"])).toEqual(["Organization", "WebSite"]);
    expect(ld[0]).not.toHaveProperty("contactPoint");
    expect(ld[0]).not.toHaveProperty("sameAs");
  });
  it("nunca inventa avaliacoes, precos ou enderecos", () => {
    const text = JSON.stringify(buildJsonLd(site({ city: "Campinas", whatsapp: "5511999999999" })));
    for (const k of ["aggregateRating", "review", "offers", "priceRange", "streetAddress", "postalCode"]) expect(text, k).not.toContain(k);
  });
  it("com dados reais: contato, redes e negocio local so com cidade", () => {
    const ld = buildJsonLd(site({ whatsapp: "5511999999999", email: "a@b.com", instagram: "bertcruz3d", facebookUrl: "https://facebook.com/x", city: "Campinas", state: "SP", serviceRegion: "Brasil" }));
    expect(ld.map((x) => x["@type"])).toEqual(["Organization", "WebSite", "LocalBusiness"]);
    const org = ld[0] as { contactPoint: unknown[]; sameAs: string[] };
    expect(org.contactPoint).toHaveLength(2);
    expect(org.sameAs).toEqual(["https://www.instagram.com/bertcruz3d/", "https://facebook.com/x"]);
    const lb = ld[2] as { address: Record<string, string>; areaServed: string };
    expect(lb.address).toEqual({ "@type": "PostalAddress", addressLocality: "Campinas", addressRegion: "SP", addressCountry: "BR" });
    expect(lb.areaServed).toBe("Brasil");
  });
  it("escapa < para um texto nao fechar a tag <script>", () => {
    const out = jsonLdString(buildJsonLd(site({ name: "</script><script>alert(1)</script>" })));
    expect(out).not.toContain("</script>");
    expect(JSON.parse(out)[0].name).toBe("</script><script>alert(1)</script>");
  });
});

describe("validacao do painel SEO e Marketing", () => {
  it("tudo opcional: vazio vira null, ausente fica ausente", () => {
    expect(siteSettingsSchema.parse({})).toEqual({});
    const r = siteSettingsSchema.parse({ companyName: "  ", whatsapp: "", ga4MeasurementId: "", siteTitle: " ", googleSiteVerification: "" });
    expect(r).toEqual({ companyName: null, whatsapp: null, ga4MeasurementId: null, siteTitle: null, googleSiteVerification: null });
  });
  it("normaliza ao validar", () => {
    const r = siteSettingsSchema.parse({ whatsapp: "(11) 99999-9999", instagram: "@bertcruz3d", state: "sp", ga4MeasurementId: "g-abc123xyz9", email: " Contato@BertCruz3D.com.br ", facebookUrl: "facebook.com/x" });
    expect(r).toMatchObject({ whatsapp: "5511999999999", instagram: "bertcruz3d", state: "SP", ga4MeasurementId: "G-ABC123XYZ9", email: "contato@bertcruz3d.com.br", facebookUrl: "https://facebook.com/x" });
  });
  it("recusa valores invalidos e campos desconhecidos", () => {
    for (const bad of [{ whatsapp: "123" }, { email: "sem-arroba" }, { instagram: "a b" }, { state: "SPP" }, { ga4MeasurementId: "UA-1" }, { googleSiteVerification: "x" }, { facebookUrl: "https://evil.com" }, { siteTitle: "a".repeat(71) }, { siteDescription: "a".repeat(301) }, { admin: true }]) {
      expect(siteSettingsSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});
