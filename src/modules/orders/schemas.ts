// Validações Zod de vendas: criação, edição, mudança de status e filtros de listagem (valor como texto decimal, data YYYY-MM-DD).
import { z } from "zod";
import { isValidIsoDate } from "@/lib/dates";
import { MAKERWORLD_URL_MAX, normalizeMakerworldUrl } from "@/lib/makerworld";
import { moneySchema } from "@/modules/pricing/schemas";

const requiredName = (label: string) =>
  z.string({ error: `Informe ${label}.` }).transform((s) => s.trim()).pipe(z.string().min(1, `Informe ${label}.`).max(150, "Máximo de 150 caracteres."));

const optionalText = z
  .string()
  .max(2000, "Máximo de 2.000 caracteres.")
  .transform((s) => { const t = s.trim(); return t === "" ? null : t; })
  .nullable()
  .optional();

// Link do modelo no MakerWorld (opcional): vazio vira null; senão precisa ser um endereço de makerworld.com (guardado normalizado, em https).
const makerworldUrl = z
  .string()
  .max(MAKERWORLD_URL_MAX, `Máximo de ${MAKERWORLD_URL_MAX} caracteres.`)
  .transform((s, ctx) => {
    if (s.trim() === "") return null;
    const url = normalizeMakerworldUrl(s);
    if (!url) { ctx.addIssue({ code: "custom", message: "Informe um link do MakerWorld (makerworld.com)." }); return z.NEVER; }
    return url;
  })
  .nullable()
  .optional();

const saleDate = z.string({ error: "Informe a data da venda." }).refine(isValidIsoDate, "Data inválida.");
export const orderMoney = moneySchema.refine((v) => Number(v) <= 9_999_999_999.99, "Valor acima do limite.");

const fields = {
  productName: requiredName("o nome do produto"),
  buyerName: requiredName("o nome do comprador"),
  salePrice: orderMoney,
  saleDate,
  description: optionalText,
  makerworldUrl,
  notes: optionalText,
};

// strict: campos administrativos (status, datas automaticas, responsavel...) enviados pelo navegador sao REJEITADOS.
export const createOrderSchema = z.object({ id: z.string().uuid("Identificador inválido."), ...fields }).strict();

export const updateOrderSchema = z.object(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()])) as { [K in keyof typeof fields]: z.ZodOptional<(typeof fields)[K]> })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Informe ao menos um campo para alterar.");

export const statusChangeSchema = z.object({
  to: z.enum(["PENDING", "COMPLETED", "CANCELLED"]),
  reason: z.string().max(2000, "Máximo de 2.000 caracteres.").optional(),
}).strict();

export const ordersQuerySchema = z
  .object({
    status: z.enum(["PENDING", "COMPLETED", "CANCELLED"]).optional(),
    q: z.string().trim().max(150).optional(),
    from: z.string().refine(isValidIsoDate, "Data inicial inválida.").optional(),
    to: z.string().refine(isValidIsoDate, "Data final inválida.").optional(),
    sort: z.enum(["createdAt", "saleDate", "salePrice", "productName", "completedAt", "cancelledAt"]).optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { path: ["to"], message: "A data final deve ser igual ou posterior à inicial." });

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderSchema>;

/** Esquema do formulario (cliente e servidor compartilham as mesmas regras). */
export const orderFormSchema = createOrderSchema.omit({ id: true });
export type OrderFormInput = z.input<typeof orderFormSchema>;
export type OrderFormOutput = z.output<typeof orderFormSchema>;
