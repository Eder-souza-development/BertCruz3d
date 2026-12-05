// Validações Zod da calculadora: peso (> 0, no máximo 100.000 g, até 3 casas), nome da peça e filtros do histórico.
import { z } from "zod";
import { isValidIsoDate } from "@/lib/dates";
import { MAX_WEIGHT_GRAMS } from "./calc";


/** Peso: decimal positivo, ate 3 casas, ate o limite tecnico. Aceita string ("12.5"); numeros JSON sao rejeitados. */
export const weightSchema = z
  .string({ error: "Informe o peso." })
  .trim()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, "Peso inválido. Use números com até 3 casas decimais.")
  .refine((v) => Number(v) > 0, "O peso deve ser maior que zero.")
  .refine((v) => Number(v) <= Number(MAX_WEIGHT_GRAMS), `O peso máximo é ${Number(MAX_WEIGHT_GRAMS).toLocaleString("pt-BR")} g.`);

export const moneySchema = z
  .string({ error: "Informe o valor." })
  .trim()
  .min(1, "Informe o valor.")
  .regex(/^\d{1,10}(\.\d{1,2})?$/, "Valor inválido. Use até 2 casas decimais.")
  .refine((v) => Number(v) > 0, "O valor deve ser maior que zero.");

export const productNameSchema = z
  .string({ error: "Informe o nome da peça." })
  .transform((s) => s.trim())
  .pipe(z.string().min(1, "Informe o nome da peça.").max(150, "Máximo de 150 caracteres."));

export const calculateBodySchema = z.object({ weightGrams: weightSchema });

export const saveCalculationSchema = z.object({
  id: z.string().uuid("Identificador inválido."),
  productName: productNameSchema,
  weightGrams: weightSchema,
  expectedReferencePrice: moneySchema,
});

export const historyQuerySchema = z
  .object({
    q: z.string().trim().max(150).optional(),
    from: z.string().refine(isValidIsoDate, "Data inicial inválida.").optional(),
    to: z.string().refine(isValidIsoDate, "Data final inválida.").optional(),
    sort: z.enum(["createdAt", "productName", "suggestedPrice", "weightGrams"]).default("createdAt"),
    order: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { path: ["to"], message: "A data final deve ser igual ou posterior à inicial." });

export const settingsPatchSchema = z.union([
  z.object({ referencePrice: moneySchema }).strict(),
  z.object({ restoreDefault: z.literal(true) }).strict(),
]);
