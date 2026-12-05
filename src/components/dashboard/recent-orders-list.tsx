// Lista das 5 vendas mais recentes, com miniatura, valor e status; cada item leva aos detalhes.
import Link from "next/link";
import { ImagePlaceholder } from "@/components/images/image-placeholder";
import { OrderStatusBadge } from "@/components/common/status-badge";
import { formatBRL, formatDateBR } from "@/lib/format";
import type { DashboardData } from "@/modules/dashboard/service";

export function RecentOrdersList({ items }: { items: DashboardData["recent"] }) {
  return (
    <section className="min-w-0 rounded-xl border bg-white p-4" aria-labelledby="recent-title" data-testid="recent">
      <div className="flex items-center justify-between"><h2 id="recent-title" className="font-semibold">Registros recentes</h2><Link href="/admin/vendas/a-fazer" className="text-sm text-blue-700 hover:underline">Ver vendas a fazer</Link></div>
      {items.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Nenhuma venda no período.</p> : (
        <ul className="mt-3 divide-y">
          {items.map((o) => (
            <li key={o.id}>
              <Link href={`/admin/vendas/${o.id}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-50" data-testid="recent-item">
                {o.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- URL assinada temporaria
                  <img src={o.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-md border bg-slate-100 object-contain" loading="lazy" />
                ) : <ImagePlaceholder className="h-12 w-12 shrink-0 rounded-md border" />}
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{o.productName}</span><span className="block truncate text-xs text-muted-foreground">{o.buyerName} · {formatDateBR(o.saleDate)}</span></span>
                <span className="shrink-0 text-right"><span className="block font-semibold">{formatBRL(o.salePrice)}</span><OrderStatusBadge status={o.status} /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
