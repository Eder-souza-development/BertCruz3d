// Consultas do dashboard. Tudo é agregado no servidor, com Decimal (sem erro de ponto flutuante):
// contagens e somas por status, média das concluídas, barras por mês de conclusão (meses vazios = 0) e 5 vendas recentes.
import "server-only";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/generated/prisma/client";
import { signPaths } from "@/lib/storage";
import type { OrderStatus } from "@/modules/orders/transitions";
import type { DashboardQuery } from "./schemas";
import { monthMinus, monthRange, resolvePeriod, todayIso, type Period } from "./period";

export type DashboardData = {
  period: Period; startDate: string | null; endDate: string | null; generatedAt: string;
  totals: { total: number; pending: number; completed: number; cancelled: number; pendingAmount: string; completedAmount: string; averageCompleted: string | null };
  distribution: { status: OrderStatus; count: number; percent: string; amount: string }[];
  monthly: { month: string; amount: string; count: number }[];
  recent: { id: string; productName: string; buyerName: string; salePrice: string; status: OrderStatus; saleDate: string; createdAt: string; imageUrl: string | null }[];
};

const STATUSES: OrderStatus[] = ["PENDING", "COMPLETED", "CANCELLED"];

/** Todas as agregacoes sao feitas no servidor, com Decimal. Nunca devolve zeros em caso de erro (a excecao propaga). */
export async function getDashboard(q: DashboardQuery, now: Date = new Date()): Promise<DashboardData> {
  const today = todayIso(now);
  const { from, to } = resolvePeriod(q.period, today, q.startDate, q.endDate);
  const where: Prisma.OrderWhereInput = from || to ? { saleDate: { ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}), ...(to ? { lte: new Date(`${to}T00:00:00.000Z`) } : {}) } } : {};
  const dateSql = Prisma.sql`${from ? Prisma.sql`AND sale_date >= ${from}::date` : Prisma.empty} ${to ? Prisma.sql`AND sale_date <= ${to}::date` : Prisma.empty}`;

  const [groups, monthRows, recentRows] = await prisma.$transaction([
    prisma.$queryRaw<{ st: OrderStatus; c: number; s: string }[]>(Prisma.sql`
      SELECT status::text AS st, COUNT(*)::int AS c, COALESCE(SUM(sale_price), 0)::text AS s FROM app.orders WHERE TRUE ${dateSql} GROUP BY status`),
    prisma.$queryRaw<{ m: string; s: string; c: number }[]>(Prisma.sql`
      SELECT to_char(completed_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') AS m, SUM(sale_price)::text AS s, COUNT(*)::int AS c
      FROM app.orders WHERE status = 'COMPLETED' AND completed_at IS NOT NULL ${dateSql} GROUP BY 1 ORDER BY 1`),
    prisma.order.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 5, select: { id: true, productName: true, buyerName: true, salePrice: true, status: true, saleDate: true, createdAt: true, images: { where: { isPrimary: true }, select: { storagePath: true }, take: 1 } } }),
  ]);

  const by = new Map(groups.map((g) => [g.st, { count: g.c, amount: new Decimal(g.s) }]));
  const get = (s: OrderStatus) => by.get(s) ?? { count: 0, amount: new Decimal(0) };
  const total = STATUSES.reduce((n, s) => n + get(s).count, 0);
  const done = get("COMPLETED");
  const avg = done.count > 0 ? done.amount.div(done.count).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2) : null; // sem vendas concluidas: nao ha media

  // Meses: do mais antigo concluido ate o mais recente (ou o mes atual), de 6 a 12 meses, preenchendo lacunas com zero.
  const thisMonth = today.slice(0, 7);
  const last = monthRows.length && monthRows[monthRows.length - 1].m > thisMonth ? monthRows[monthRows.length - 1].m : thisMonth;
  const earliest = monthRows.length ? monthRows[0].m : last;
  const first = [earliest < monthMinus(last, 5) ? earliest : monthMinus(last, 5), monthMinus(last, 11)].reduce((a, b) => (a > b ? a : b)); // 6 a 12 meses
  const mm = new Map(monthRows.map((r) => [r.m, r]));
  const monthly = monthRange(first, last).map((month) => ({ month, amount: new Decimal(mm.get(month)?.s ?? 0).toFixed(2), count: mm.get(month)?.c ?? 0 }));

  let urls = new Map<string, string>();
  try { urls = await signPaths(recentRows.flatMap((r) => r.images.map((i) => i.storagePath))); } catch { console.error("[dashboard] falha ao assinar URLs de miniaturas"); }

  return {
    period: q.period, startDate: from, endDate: to, generatedAt: now.toISOString(),
    totals: { total, pending: get("PENDING").count, completed: done.count, cancelled: get("CANCELLED").count, pendingAmount: get("PENDING").amount.toFixed(2), completedAmount: done.amount.toFixed(2), averageCompleted: avg },
    distribution: STATUSES.map((status) => ({ status, count: get(status).count, percent: total ? new Decimal(get(status).count).mul(100).div(total).toDecimalPlaces(1).toFixed(1) : "0.0", amount: get(status).amount.toFixed(2) })),
    monthly,
    recent: recentRows.map((r) => ({ id: r.id, productName: r.productName, buyerName: r.buyerName, salePrice: r.salePrice.toFixed(2), status: r.status, saleDate: r.saleDate.toISOString().slice(0, 10), createdAt: r.createdAt.toISOString(), imageUrl: r.images[0] ? urls.get(r.images[0].storagePath) ?? null : null })),
  };
}
