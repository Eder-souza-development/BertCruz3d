// Histórico de cálculos: salvar manualmente (idempotente por UUID, guarda um 'snapshot' dos parâmetros usados), listar, buscar e excluir.
import "server-only";
import { fail } from "@/lib/api";
import { prisma } from "@/lib/db/prisma";
import { startOfDaySP, startOfNextDaySP } from "@/lib/dates";
import { Prisma } from "@/generated/prisma/client";
import type { z } from "zod";
import { calculatePrice, type PriceCalculation } from "../calc";
import type { historyQuerySchema, saveCalculationSchema } from "../schemas";

export type CalculationDTO = PriceCalculation & { id: string; productName: string; createdAt: string; createdByName: string };

type Row = Prisma.PriceCalculationGetPayload<{ include: { creator: { select: { fullName: true } } } }>;
const include = { creator: { select: { fullName: true } } } as const;

const toDTO = (r: Row): CalculationDTO => ({
  id: r.id, productName: r.productName,
  weightGrams: r.weightGrams.toFixed(3), referenceWeight: r.referenceWeight.toFixed(3), referencePrice: r.referencePrice.toFixed(2),
  pricePerGram: r.pricePerGram.toFixed(6), percentage: r.percentage.toFixed(6), suggestedPrice: r.suggestedPrice.toFixed(2),
  createdAt: r.createdAt.toISOString(), createdByName: r.creator.fullName,
});

/** Calcula com a configuracao vigente (somente leitura). */
export async function calculateWithCurrentSettings(weightGrams: string): Promise<PriceCalculation> {
  const s = await prisma.pricingSettings.findFirst();
  if (!s) return fail(503, "Configuração de precificação não inicializada. Execute o seed.", "SETTINGS_MISSING");
  return calculatePrice(weightGrams, s.referenceWeight.toString(), s.referencePrice.toFixed(2));
}

type SaveInput = z.infer<typeof saveCalculationSchema>;

const sameContent = (r: Row, i: SaveInput, adminId: string) =>
  r.createdBy === adminId && r.productName === i.productName && r.weightGrams.toFixed(3) === Number(i.weightGrams).toFixed(3);

/**
 * Salva um snapshot. O servidor recalcula tudo: o navegador so informa nome, peso e o preco de referencia que viu.
 * Idempotente pelo `id` gerado no cliente. Retorna `created=false` quando o mesmo pedido ja havia sido gravado.
 */
export async function saveCalculation(input: SaveInput, adminId: string): Promise<{ item: CalculationDTO; created: boolean }> {
  const existing = await prisma.priceCalculation.findUnique({ where: { id: input.id }, include });
  if (existing) {
    if (sameContent(existing, input, adminId)) return { item: toDTO(existing), created: false };
    return fail(409, "Identificador já utilizado por outro cálculo.", "ID_CONFLICT");
  }

  try {
    return await prisma.$transaction(async (tx) => {
      // Trava a configuracao (FOR SHARE): alteracao concorrente aguarda este salvamento terminar.
      await tx.$queryRaw`select id from app.pricing_settings for share`;
      const s = await tx.pricingSettings.findFirst();
      if (!s) return fail(503, "Configuração de precificação não inicializada. Execute o seed.", "SETTINGS_MISSING");
      const calc = calculatePrice(input.weightGrams, s.referenceWeight.toString(), s.referencePrice.toFixed(2));
      if (Number(calc.referencePrice) !== Number(input.expectedReferencePrice)) {
        return fail(409, "O preço de referência foi alterado. Confirme o novo resultado.", "SETTINGS_CHANGED", { current: calc });
      }
      const row = await tx.priceCalculation.create({
        data: {
          id: input.id, productName: input.productName, weightGrams: calc.weightGrams, referenceWeight: calc.referenceWeight,
          referencePrice: calc.referencePrice, pricePerGram: calc.pricePerGram, percentage: calc.percentage,
          suggestedPrice: calc.suggestedPrice, createdBy: adminId,
        },
        include,
      });
      return { item: toDTO(row), created: true };
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      // Corrida entre dois envios do mesmo id: o outro venceu.
      const again = await prisma.priceCalculation.findUnique({ where: { id: input.id }, include });
      if (again && sameContent(again, input, adminId)) return { item: toDTO(again), created: false };
      return fail(409, "Identificador já utilizado por outro cálculo.", "ID_CONFLICT");
    }
    throw e;
  }
}

export async function listCalculations(q: z.infer<typeof historyQuerySchema>) {
  const where: Prisma.PriceCalculationWhereInput = {
    ...(q.q ? { productName: { contains: q.q, mode: "insensitive" } } : {}),
    ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: startOfDaySP(q.from) } : {}), ...(q.to ? { lt: startOfNextDaySP(q.to) } : {}) } } : {}),
  };
  const [total, rows] = await prisma.$transaction([
    prisma.priceCalculation.count({ where }),
    prisma.priceCalculation.findMany({
      where, include, orderBy: [{ [q.sort]: q.order }, { id: "asc" }], skip: (q.page - 1) * q.pageSize, take: q.pageSize,
    }),
  ]);
  return { items: rows.map(toDTO), page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) };
}

export async function getCalculation(id: string): Promise<CalculationDTO> {
  const r = await prisma.priceCalculation.findUnique({ where: { id }, include });
  if (!r) return fail(404, "Cálculo não encontrado.", "NOT_FOUND");
  return toDTO(r);
}

export async function deleteCalculation(id: string): Promise<void> {
  const r = await prisma.priceCalculation.deleteMany({ where: { id } });
  if (r.count === 0) fail(404, "Cálculo não encontrado.", "NOT_FOUND");
}
