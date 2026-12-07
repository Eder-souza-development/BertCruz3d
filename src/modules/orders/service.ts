// Regras e acesso a dados das vendas: criar (idempotente), editar, trocar status e listar com miniaturas.
// O status inicial e as datas de conclusão/cancelamento são SEMPRE definidos pelo servidor; mudanças usam update condicional para evitar corrida.
import "server-only";
import { fail } from "@/lib/api";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/generated/prisma/client";
import { canTransition, type OrderStatus } from "./transitions";
import type { CreateOrderInput, UpdateOrderInput } from "./schemas";
import { signPaths } from "@/lib/storage";
import type { z } from "zod";
import type { ordersQuerySchema } from "./schemas";

export type OrderDTO = {
  id: string; productName: string; buyerName: string; description: string | null; makerworldUrl: string | null; salePrice: string; status: OrderStatus;
  notes: string | null; saleDate: string; completedAt: string | null; cancelledAt: string | null; cancellationReason: string | null;
  createdAt: string; updatedAt: string; createdByName: string;
};

export type OrderListItem = OrderDTO & { primaryImageUrl: string | null; imageCount: number };

const include = { creator: { select: { fullName: true } } } as const;
type Row = Prisma.OrderGetPayload<{ include: typeof include }>;

export const toOrderDTO = (r: Row): OrderDTO => ({
  id: r.id, productName: r.productName, buyerName: r.buyerName, description: r.description, makerworldUrl: r.makerworldUrl, salePrice: r.salePrice.toFixed(2),
  status: r.status, notes: r.notes, saleDate: r.saleDate.toISOString().slice(0, 10),
  completedAt: r.completedAt?.toISOString() ?? null, cancelledAt: r.cancelledAt?.toISOString() ?? null, cancellationReason: r.cancellationReason,
  createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(), createdByName: r.creator.fullName,
});

const asDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const nn = <T,>(v: T | null | undefined) => (v === undefined ? undefined : v);

const sameContent = (r: Row, i: CreateOrderInput, adminId: string) =>
  r.createdBy === adminId && r.productName === i.productName && r.buyerName === i.buyerName &&
  r.salePrice.toFixed(2) === Number(i.salePrice).toFixed(2) && r.saleDate.toISOString().slice(0, 10) === i.saleDate &&
  (r.description ?? null) === (i.description ?? null) && (r.notes ?? null) === (i.notes ?? null) &&
  (r.makerworldUrl ?? null) === (i.makerworldUrl ?? null);

/** Cria venda PENDING. Idempotente pelo id do cliente: reenvio identico devolve a mesma venda (created=false). */
export async function createOrder(input: CreateOrderInput, adminId: string): Promise<{ order: OrderDTO; created: boolean }> {
  const existing = await prisma.order.findUnique({ where: { id: input.id }, include });
  if (existing) {
    return sameContent(existing, input, adminId) ? { order: toOrderDTO(existing), created: false } : fail(409, "Identificador já utilizado por outra venda.", "ID_CONFLICT");
  }
  try {
    const row = await prisma.order.create({
      data: {
        id: input.id, productName: input.productName, buyerName: input.buyerName, salePrice: input.salePrice, saleDate: asDate(input.saleDate),
        description: input.description ?? null, notes: input.notes ?? null, makerworldUrl: input.makerworldUrl ?? null,
        status: "PENDING", createdBy: adminId, // status e responsavel SEMPRE definidos pelo servidor
      },
      include,
    });
    return { order: toOrderDTO(row), created: true };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const again = await prisma.order.findUnique({ where: { id: input.id }, include });
      if (again && sameContent(again, input, adminId)) return { order: toOrderDTO(again), created: false };
      return fail(409, "Identificador já utilizado por outra venda.", "ID_CONFLICT");
    }
    throw e;
  }
}

export async function getOrder(id: string): Promise<OrderDTO> {
  const r = await prisma.order.findUnique({ where: { id }, include });
  return r ? toOrderDTO(r) : fail(404, "Venda não encontrada.", "NOT_FOUND");
}

/** Edita campos permitidos. Atomico: a condicao de status esta no proprio UPDATE (nao ha janela entre checar e gravar). */
export async function updateOrder(id: string, input: UpdateOrderInput): Promise<OrderDTO> {
  const data: Prisma.OrderUpdateManyMutationInput = {
    productName: input.productName, buyerName: input.buyerName, salePrice: input.salePrice,
    saleDate: input.saleDate ? asDate(input.saleDate) : undefined, description: nn(input.description), notes: nn(input.notes),
    makerworldUrl: nn(input.makerworldUrl),
  };
  const r = await prisma.order.updateMany({ where: { id, status: { in: ["PENDING", "COMPLETED"] } }, data });
  if (r.count === 0) {
    const cur = await prisma.order.findUnique({ where: { id }, select: { status: true } });
    if (!cur) return fail(404, "Venda não encontrada.", "NOT_FOUND");
    return fail(409, "Vendas canceladas não podem ser editadas. Restaure a venda para editá-la.", "ORDER_CANCELLED");
  }
  return getOrder(id);
}

/** Aplica uma das quatro transicoes autorizadas, de forma atomica e com datas automaticas. */
export async function changeStatus(id: string, to: OrderStatus, reason?: string): Promise<OrderDTO> {
  const cur = await prisma.order.findUnique({ where: { id }, select: { status: true } });
  if (!cur) return fail(404, "Venda não encontrada.", "NOT_FOUND");
  const from = cur.status as OrderStatus;
  if (!canTransition(from, to)) return fail(409, `Transição de ${from} para ${to} não permitida.`, "INVALID_TRANSITION");

  const now = new Date();
  const data: Prisma.OrderUpdateManyMutationInput =
    to === "COMPLETED" ? { status: "COMPLETED", completedAt: now }
    : to === "CANCELLED" ? { status: "CANCELLED", cancelledAt: now, cancellationReason: reason?.trim() ? reason.trim() : null }
    : { status: "PENDING", completedAt: null, cancelledAt: null, cancellationReason: null };

  const r = await prisma.order.updateMany({ where: { id, status: from }, data }); // so aplica se ninguem mudou o status antes
  if (r.count === 0) return fail(409, "O status da venda foi alterado por outra operação. Atualize a página.", "STATUS_CONFLICT");
  return getOrder(id);
}

export async function listOrders(q: z.infer<typeof ordersQuerySchema>) {
  const where: Prisma.OrderWhereInput = {
    ...(q.status ? { status: q.status } : {}),
    ...(q.q ? { OR: [{ productName: { contains: q.q, mode: "insensitive" } }, { buyerName: { contains: q.q, mode: "insensitive" } }] } : {}),
    ...(q.from || q.to ? { saleDate: { ...(q.from ? { gte: asDate(q.from) } : {}), ...(q.to ? { lte: asDate(q.to) } : {}) } } : {}),
  };
  const defaultSort = q.status === "COMPLETED" ? "completedAt" : q.status === "CANCELLED" ? "cancelledAt" : q.status === "PENDING" ? "saleDate" : "createdAt";
  const sort = q.sort ?? defaultSort;
  const [total, rows, sum] = await prisma.$transaction([
    prisma.order.count({ where }),
    prisma.order.findMany({ where, include, orderBy: [{ [sort]: q.order }, { createdAt: "desc" }, { id: "asc" }], skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.order.aggregate({ where, _sum: { salePrice: true } }),
  ]);
  const ids = rows.map((r) => r.id);
  const [primaries, counts] = ids.length ? await Promise.all([
    prisma.orderImage.findMany({ where: { orderId: { in: ids }, isPrimary: true }, select: { orderId: true, storagePath: true } }),
    prisma.orderImage.groupBy({ by: ["orderId"], where: { orderId: { in: ids } }, _count: { _all: true } }),
  ]) : [[], []];
  let urls = new Map<string, string>();
  try { urls = await signPaths(primaries.map((p) => p.storagePath)); } catch { console.error("[orders] falha ao assinar URLs de miniaturas"); }
  const primaryOf = new Map(primaries.map((p) => [p.orderId, urls.get(p.storagePath) ?? null]));
  const countOf = new Map(counts.map((c) => [c.orderId, c._count._all]));
  const items: OrderListItem[] = rows.map((r) => ({ ...toOrderDTO(r), primaryImageUrl: primaryOf.get(r.id) ?? null, imageCount: countOf.get(r.id) ?? 0 }));
  return {
    items, page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
    sumSalePrice: (sum._sum.salePrice ?? new Prisma.Decimal(0)).toFixed(2),
  };
}
