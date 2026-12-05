// POST /api/pricing/calculate: simula o preço pelo peso (não salva nada; o cálculo é feito no servidor).
import { adminRoute, readJson } from "@/lib/api";
import { calculateBodySchema } from "@/modules/pricing/schemas";
import { calculateWithCurrentSettings } from "@/modules/pricing/history/service";

export const POST = adminRoute(async (req) => {
  const { weightGrams } = calculateBodySchema.parse(await readJson(req));
  return Response.json(await calculateWithCurrentSettings(weightGrams));
});
