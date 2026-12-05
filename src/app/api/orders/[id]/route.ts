// GET detalhes e PATCH edição de uma venda. Não existe DELETE: vendas nunca são excluídas.
import { adminRoute, readJson } from "@/lib/api";
import { orderIdOf } from "@/modules/orders/ids";
import { updateOrderSchema } from "@/modules/orders/schemas";
import { getOrder, updateOrder } from "@/modules/orders/service";

// Sem DELETE: vendas nunca sao excluidas definitivamente.
export const GET = adminRoute(async (_r, _a, ctx) => Response.json(await getOrder(await orderIdOf(ctx))));

export const PATCH = adminRoute(async (req, _a, ctx) => {
  const id = await orderIdOf(ctx);
  return Response.json(await updateOrder(id, updateOrderSchema.parse(await readJson(req))));
});
