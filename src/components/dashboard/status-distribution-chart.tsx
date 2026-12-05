// Gráfico de rosca (SVG) com a distribuição por status, quantidade, percentual e valor.
import { formatBRL } from "@/lib/format";
import type { DashboardData } from "@/modules/dashboard/service";

const META = { PENDING: { label: "A fazer", color: "#d97706" }, COMPLETED: { label: "Concluídas", color: "#16a34a" }, CANCELLED: { label: "Canceladas", color: "#dc2626" } } as const;

export function StatusDistributionChart({ data }: { data: DashboardData["distribution"] }) {
  const total = data.reduce((n, d) => n + d.count, 0);
  const R = 15.9155; // circunferencia = 100
  const segs = data.filter((d) => d.count > 0).map((d, i, arr) => ({ d, len: (d.count / total) * 100, start: arr.slice(0, i).reduce((n, x) => n + (x.count / total) * 100, 0) }));
  return (
    <section className="min-w-0 rounded-xl border bg-white p-4" aria-labelledby="dist-title" data-testid="distribution">
      <h2 id="dist-title" className="font-semibold">Distribuição por status</h2>
      {total === 0 ? <p className="mt-4 text-sm text-muted-foreground">Nenhuma venda no período.</p> : (
        <div className="mt-3 flex flex-wrap items-center gap-6">
          <svg viewBox="0 0 42 42" className="h-36 w-36 shrink-0" role="img" aria-label={`Distribuição: ${data.map((d) => `${META[d.status].label} ${d.percent}%`).join(", ")}`}>
            <circle cx="21" cy="21" r={R} fill="none" stroke="#e5e7eb" strokeWidth="6" />
            {segs.map(({ d, len, start }) => <circle key={d.status} cx="21" cy="21" r={R} fill="none" stroke={META[d.status].color} strokeWidth="6" strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={25 - start} />)}
            <text x="21" y="22" textAnchor="middle" className="fill-slate-900 text-[7px] font-bold">{total}</text>
          </svg>
          <ul className="min-w-0 flex-1 space-y-2 text-sm">
            {data.map((d) => (
              <li key={d.status} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5" data-testid={`dist-${d.status}`}>
                <span className="flex items-center gap-2"><span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: META[d.status].color }} />{META[d.status].label}</span>
                <span className="text-right"><strong>{d.count}</strong> · {Number(d.percent).toLocaleString("pt-BR", { minimumFractionDigits: 1 })}% · {formatBRL(d.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
