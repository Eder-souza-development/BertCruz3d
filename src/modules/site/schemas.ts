// Validação das configurações de SEO e Marketing. Tudo é opcional: vazio vira null (= usar o valor automático).
// Cada campo é normalizado ao validar (ex.: WhatsApp só com dígitos, Instagram sem @), então o banco sempre recebe o formato final.
import { z } from "zod";
import {
  normalizeFacebookUrl, normalizeGa4, normalizeGoogleBusinessUrl, normalizeInstagram, normalizeSiteVerification, normalizeWhatsapp,
} from "@/lib/seo";

/** Texto livre com limite; vazio -> null. */
const text = (max: number) =>
  z.string().max(max, `Máximo de ${max} caracteres.`).transform((s) => { const t = s.trim(); return t === "" ? null : t; }).nullable().optional();

/** Campo que passa por um normalizador (null do normalizador = inválido). */
const normalized = (fn: (v: string) => string | null, message: string, max = 600) =>
  z.string().max(max, `Máximo de ${max} caracteres.`)
    .transform((s, ctx) => {
      const t = s.trim();
      if (!t) return null;
      const r = fn(t);
      if (r === null) { ctx.addIssue({ code: "custom", message }); return z.NEVER; }
      return r;
    })
    .nullable().optional();

const email = normalized((v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 150 ? v.toLowerCase() : null), "E-mail inválido.", 150);
const state = normalized((v) => (/^[A-Za-z]{2}$/.test(v) ? v.toUpperCase() : null), "Use a sigla do estado com 2 letras (ex.: SP).", 2);

export const siteSettingsSchema = z.object({
  companyName: text(150),
  siteTitle: text(70),
  siteDescription: text(300),
  whatsapp: normalized(normalizeWhatsapp, "WhatsApp inválido. Informe DDD e número (ex.: (11) 99999-9999).", 40),
  email,
  instagram: normalized(normalizeInstagram, "Informe o usuário do Instagram (ex.: bertcruz3d).", 120),
  facebookUrl: normalized(normalizeFacebookUrl, "Informe um link do Facebook (facebook.com)."),
  city: text(100),
  state,
  serviceRegion: text(200),
  businessHours: text(200),
  googleBusinessUrl: normalized(normalizeGoogleBusinessUrl, "Informe o link do Perfil da Empresa no Google (google.com ou g.page)."),
  googleSiteVerification: normalized(normalizeSiteVerification, "Código inválido. Cole só o conteúdo de content=\"...\" da meta tag do Search Console.", 400),
  ga4MeasurementId: normalized(normalizeGa4, "ID inválido. Use o formato G-XXXXXXXXXX.", 40),
}).strict();

export type SiteSettingsInput = z.infer<typeof siteSettingsSchema>;
export type SiteSettingsFormInput = z.input<typeof siteSettingsSchema>;
