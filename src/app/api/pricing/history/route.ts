// GET lista o histórico de cálculos e POST salva um cálculo manualmente.
import { adminRoute, readJson } from "@/lib/api";
import { historyQuerySchema, saveCalculationSchema } from "@/modules/pricing/schemas";
import { listCalculations, saveCalculation } from "@/modules/pricing/history/service";

export const GET = adminRoute(async (req) => {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  return Response.json(await listCalculations(historyQuerySchema.parse(params)));
});

export const POST = adminRoute(async (req, admin) => {
  const input = saveCalculationSchema.parse(await readJson(req));
  const { item, created } = await saveCalculation(input, admin.profileId);
  return Response.json(item, { status: created ? 201 : 200 });
});
