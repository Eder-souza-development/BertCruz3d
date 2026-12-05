// Gráfico de barras (feito em HTML/CSS) do valor concluído por mês, com texto alternativo para leitores de tela.
import { formatBRL } from "@/lib/format";
import type { DashboardData } from "@/modules/dashboard/service";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const label = (ym: string) => `${MONTHS[Number(ym.slice(5)) - 1]}/${ym.slice(2, 4)}`;

export function MonthlyCompletedChart({ data }: { data: DashboardData["monthly"] }) {
  const max = Math.max(...data.map((d) => Number(d.amount)), 0);
  return (
    <section className="min-w-0 rounded-xl border bg-white p-4" aria-labelledby="month-title" data-testid="monthly">
      <h2 id="month-title" className="font-semibold">Valor das vendas concluídas por mês</h2>
      <p className="text-xs text-muted-foreground">Agrupado pelo mês da conclusão, conforme o estado atual das vendas. Não é um demonstrativo financeiro histórico.</p>
      <div className="mt-4 flex h-48 items-end gap-2 overflow-x-auto" role="img" aria-label={`Valores concluídos por mês: ${data.map((d) => `${label(d.month)} ${formatBRL(d.amount)}`).join("; ")}`}>
        {data.map((d) => (
          <div key={d.month} className="flex h-full min-w-10 flex-1 flex-col justify-end text-center" data-testid="month-bar" data-month={d.month} data-amount={d.amount}>
            <span className="mb-1 text-[10px] leading-tight text-slate-600">{Number(d.amount) > 0 ? formatBRL(d.amount) : "—"}</span>
            <div className="w-full rounded-t bg-blue-600" style={{ height: max > 0 ? `${Math.max((Number(d.amount) / max) * 80, Number(d.amount) > 0 ? 2 : 0)}%` : "0%" }} />
            <span className="mt-1 border-t pt-1 text-xs text-slate-600">{label(d.month)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
