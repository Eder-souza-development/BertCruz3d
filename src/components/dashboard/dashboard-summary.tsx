// Os 7 cartões de indicadores do dashboard.
import { CheckCircle2, ClipboardList, Clock, Coins, Hourglass, TrendingUp, XCircle } from "lucide-react";
import { formatBRL } from "@/lib/format";
import type { DashboardData } from "@/modules/dashboard/service";
import { StatCard } from "./stat-card";

export function DashboardSummary({ t }: { t: DashboardData["totals"] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="summary">
      <StatCard testId="stat-total" label="Total de registros" value={String(t.total)} hint="A fazer + concluídas + canceladas" Icon={ClipboardList} />
      <StatCard testId="stat-pending" label="A fazer" value={String(t.pending)} Icon={Clock} />
      <StatCard testId="stat-completed" label="Concluídas" value={String(t.completed)} Icon={CheckCircle2} />
      <StatCard testId="stat-cancelled" label="Canceladas" value={String(t.cancelled)} Icon={XCircle} />
      <StatCard testId="stat-pending-amount" label="Valor a fazer" value={formatBRL(t.pendingAmount)} hint="Soma das vendas a fazer" Icon={Hourglass} />
      <StatCard testId="stat-completed-amount" label="Valor concluído" value={formatBRL(t.completedAmount)} hint="Soma das vendas concluídas" Icon={Coins} />
      <StatCard testId="stat-average" label="Valor médio concluído" value={t.averageCompleted === null ? "—" : formatBRL(t.averageCompleted)} hint={t.averageCompleted === null ? "Sem vendas concluídas no período" : "Concluído ÷ quantidade concluída"} Icon={TrendingUp} />
    </div>
  );
}
