// Configuração de preço de referência (singleton): ler e alterar com controle de concorrência. Alterar NÃO muda cálculos antigos (eles guardam snapshot).
import "server-only";
import { fail } from "@/lib/api";
import { prisma } from "@/lib/db/prisma";
import { DEFAULT_REFERENCE_PRICE, calculatePrice } from "@/modules/pricing/calc";

export type PricingSettingsDTO = {
  referenceWeight: string; referencePrice: string; pricePerGram: string; updatedAt: string; updatedByName: string;
};

function toDTO(s: { referenceWeight: { toString(): string }; referencePrice: { toFixed(n: number): string }; updatedAt: Date; updater: { fullName: string } }): PricingSettingsDTO {
  const calc = calculatePrice("1", s.referenceWeight.toString(), s.referencePrice.toFixed(2));
  return { referenceWeight: String(Number(s.referenceWeight.toString())), referencePrice: s.referencePrice.toFixed(2), pricePerGram: calc.pricePerGram, updatedAt: s.updatedAt.toISOString(), updatedByName: s.updater.fullName };
}

export async function getPricingSettings(): Promise<PricingSettingsDTO> {
  const s = await prisma.pricingSettings.findFirst({ include: { updater: { select: { fullName: true } } } });
  if (!s) return fail(503, "Configuração de precificação não inicializada. Execute o seed.", "SETTINGS_MISSING");
  return toDTO(s);
}

export async function updatePricingSettings(referencePrice: string, adminProfileId: string): Promise<PricingSettingsDTO> {
  const current = await prisma.pricingSettings.findFirst({ select: { id: true } });
  if (!current) return fail(503, "Configuração de precificação não inicializada. Execute o seed.", "SETTINGS_MISSING");
  const s = await prisma.pricingSettings.update({
    where: { id: current.id },
    data: { referencePrice, updatedBy: adminProfileId },
    include: { updater: { select: { fullName: true } } },
  });
  return toDTO(s);
}

export const restoreDefaultPricing = (adminProfileId: string) => updatePricingSettings(DEFAULT_REFERENCE_PRICE, adminProfileId);
