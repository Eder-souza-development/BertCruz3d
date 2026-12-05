// GET lista vendas (filtros, paginação) e POST cria uma venda (idempotente pelo id enviado pelo cliente).
import { adminRoute, readJson } from "@/lib/api";
import { createOrderSchema, ordersQuerySchema } from "@/modules/orders/schemas";
import { createOrder, listOrders } from "@/modules/orders/service";

export const GET = adminRoute(async (req) => Response.json(await listOrders(ordersQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams)))));

export const POST = adminRoute(async (req, admin) => {
  const { order, created } = await createOrder(createOrderSchema.parse(await readJson(req)), admin.profileId);
  return Response.json(order, { status: created ? 201 : 200 });
});
