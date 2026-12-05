// Dashboard: lê o filtro de período da URL, busca os números no servidor (modules/dashboard) e monta indicadores, gráficos e recentes.
// Em caso de erro mostra uma mensagem clara — nunca zeros enganosos.
import Link from "next/link";
import { ErrorState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";
import { DashboardPeriodFilter } from "@/components/dashboard/period-filter";
import { DashboardQuickActions } from "@/components/dashboard/quick-actions";
import { DashboardSummary } from "@/components/dashboard/dashboard-summary";
import { MonthlyCompletedChart } from "@/components/dashboard/monthly-completed-chart";
import { RecentOrdersList } from "@/components/dashboard/recent-orders-list";
import { StatusDistributionChart } from "@/components/dashboard/status-distribution-chart";
import { Button } from "@/components/ui/button";
import { formatDateBR, formatDateTimeBR } from "@/lib/format";
import { requireAdmin } from "@/modules/auth/session";
import { PERIOD_LABEL } from "@/modules/dashboard/period";
import { dashboardQuerySchema } from "@/modules/dashboard/schemas";
import { getDashboard, type DashboardData } from "@/modules/dashboard/service";

export const metadata = { title: "Dashboard - BertCruz3D" };
export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireAdmin();
  const raw = await searchParams;
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const parsed = dashboardQuerySchema.safeParse(flat);
  const header = <PageHeader title="Dashboard" description={`Olá, ${admin.fullName}.`} actions={<DashboardQuickActions />} />;

  if (!parsed.success) {
    return (<>{header}<DashboardPeriodFilter period="all" /><div className="mt-4"><ErrorState title="Filtro inválido" description={parsed.error.issues[0]?.message ?? "Verifique o período informado."} action={<Button render={<Link href="/admin/dashboard" />}>Limpar filtro</Button>} /></div></>);
  }
  let data: DashboardData;
  try { data = await getDashboard(parsed.data); } catch (e) {
    console.error("[dashboard] falha na consulta:", e instanceof Error ? e.message : "desconhecido");
    return (<>{header}<ErrorState title="Não foi possível carregar o dashboard" description="Os indicadores não foram exibidos para não mostrar valores incorretos. Tente novamente." action={<Button render={<Link href="/admin/dashboard" />}>Tentar novamente</Button>} /></>);
  }
  const range = data.startDate || data.endDate ? `${data.startDate ? formatDateBR(data.startDate) : "início"} a ${data.endDate ? formatDateBR(data.endDate) : "hoje"}` : null;
  return (
    <>
      {header}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <DashboardPeriodFilter period={data.period} startDate={parsed.data.startDate} endDate={parsed.data.endDate} />
        <p className="text-xs text-muted-foreground" data-testid="period-info">{PERIOD_LABEL[data.period]}{range ? ` (${range})` : ""} · filtrado pela data da venda · gerado em {formatDateTimeBR(data.generatedAt)}</p>
      </div>
      <div className="space-y-4">
        <DashboardSummary t={data.totals} />
        <div className="grid gap-4 lg:grid-cols-2"><StatusDistributionChart data={data.distribution} /><MonthlyCompletedChart data={data.monthly} /></div>
        <RecentOrdersList items={data.recent} />
      </div>
    </>
  );
}
