// Configurações de SEO e Marketing (registro único): ler e gravar. A página pública lê estas configurações em public.ts.
import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/generated/prisma/client";
import type { SiteSettingsInput } from "./schemas";

const FIELDS = [
  "companyName", "siteTitle", "siteDescription", "whatsapp", "email", "instagram", "facebookUrl", "city", "state",
  "serviceRegion", "businessHours", "googleBusinessUrl", "googleSiteVerification", "ga4MeasurementId",
] as const;

export type SiteSettingsDTO = { [K in (typeof FIELDS)[number]]: string | null } & { updatedAt: string | null };

const empty = (): SiteSettingsDTO => ({ ...Object.fromEntries(FIELDS.map((k) => [k, null])), updatedAt: null }) as SiteSettingsDTO;

export async function getSiteSettings(): Promise<SiteSettingsDTO> {
  const r = await prisma.siteSettings.findFirst();
  if (!r) return empty();
  return { ...Object.fromEntries(FIELDS.map((k) => [k, r[k] ?? null])), updatedAt: r.updatedAt.toISOString() } as SiteSettingsDTO;
}

/** Grava (cria na primeira vez, depois atualiza). Campos não enviados ficam como estão; "" já chega aqui como null (apaga). */
export async function saveSiteSettings(input: SiteSettingsInput): Promise<SiteSettingsDTO> {
  const data = Object.fromEntries(FIELDS.filter((k) => input[k] !== undefined).map((k) => [k, input[k]])) as Prisma.SiteSettingsUncheckedUpdateInput;
  const update = async () => {
    const cur = await prisma.siteSettings.findFirst({ select: { id: true } });
    if (!cur) return false;
    await prisma.siteSettings.update({ where: { id: cur.id }, data });
    return true;
  };
  if (!(await update())) {
    try { await prisma.siteSettings.create({ data: data as Prisma.SiteSettingsUncheckedCreateInput }); }
    catch (e) {
      // Duas gravações simultâneas na primeira vez: o índice único recusa a segunda; ela vira atualização.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") await update(); else throw e;
    }
  }
  return getSiteSettings();
}
