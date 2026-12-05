// DELETE exclui um cálculo do histórico (a única exclusão permitida no sistema).
import { z } from "zod";
import { adminRoute, fail } from "@/lib/api";
import { deleteCalculation, getCalculation } from "@/modules/pricing/history/service";

const idOf = async (ctx: { params: Promise<Record<string, string>> }) => {
  const id = (await ctx.params).id;
  return z.string().uuid().safeParse(id).success ? id : fail(404, "Cálculo não encontrado.", "NOT_FOUND");
};

export const GET = adminRoute(async (_req, _admin, ctx) => Response.json(await getCalculation(await idOf(ctx))));

export const DELETE = adminRoute(async (_req, _admin, ctx) => {
  await deleteCalculation(await idOf(ctx));
  return new Response(null, { status: 204 });
});
