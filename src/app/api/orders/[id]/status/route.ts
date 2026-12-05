// PATCH muda o status da venda seguindo as transições permitidas.
import { adminRoute, readJson } from "@/lib/api";
import { orderIdOf } from "@/modules/orders/ids";
import { statusChangeSchema } from "@/modules/orders/schemas";
import { changeStatus } from "@/modules/orders/service";

export const PATCH = adminRoute(async (req, _a, ctx) => {
  const id = await orderIdOf(ctx);
  const { to, reason } = statusChangeSchema.parse(await readJson(req));
  return Response.json(await changeStatus(id, to, reason));
});
