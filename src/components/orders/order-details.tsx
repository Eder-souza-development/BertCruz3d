import { ImagePlaceholder } from "@/components/images/image-placeholder";
import { OrderStatusBadge } from "@/components/common/status-badge";
import { formatBRL, formatDateBR, formatDateTimeBR } from "@/lib/format";
import type { OrderDTO } from "@/modules/orders/service";

export function OrderDetails({ order }: { order: OrderDTO }) {
  const rows: [string, string][] = [
    ["Comprador", order.buyerName],
    ["Valor da venda", formatBRL(order.salePrice)],
    ["Data da venda", formatDateBR(order.saleDate)],
    ["Registrada em", formatDateTimeBR(order.createdAt)],
    ["Registrada por", order.createdByName],
    ["Última atualização", formatDateTimeBR(order.updatedAt)],
    ...(order.completedAt ? [["Concluída em", formatDateTimeBR(order.completedAt)] as [string, string]] : []),
    ...(order.cancelledAt ? [["Cancelada em", formatDateTimeBR(order.cancelledAt)] as [string, string]] : []),
    ...(order.status === "CANCELLED" ? [["Motivo do cancelamento", order.cancellationReason ?? "Não informado"] as [string, string]] : []),
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="overflow-hidden rounded-xl border bg-white"><ImagePlaceholder className="aspect-[4/3] w-full" /></div>
      <div className="space-y-4">
        <div className="flex items-center gap-3"><h2 className="text-xl font-semibold">{order.productName}</h2><OrderStatusBadge status={order.status} /></div>
        <dl className="divide-y rounded-xl border bg-white text-sm">
          {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="break-words text-right font-medium">{v}</dd></div>)}
        </dl>
        {([["Descrição", order.description], ["Observações", order.notes]] as const).map(([k, v]) => v && (
          <div key={k} className="rounded-xl border bg-white p-4"><h3 className="text-sm font-semibold">{k}</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{v}</p></div>
        ))}
      </div>
    </div>
  );
}
