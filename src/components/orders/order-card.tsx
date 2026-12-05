import Link from "next/link";
import { Eye, Pencil } from "lucide-react";
import { ImagePlaceholder } from "@/components/images/image-placeholder";
import { OrderStatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { formatBRL, formatDateBR, formatDateTimeBR } from "@/lib/format";
import type { OrderDTO } from "@/modules/orders/service";
import { canEdit } from "@/modules/orders/transitions";
import { OrderStatusActions } from "./order-status-actions";

export function OrderCard({ order, onChanged }: { order: OrderDTO; onChanged: () => void }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-xl border bg-white" data-testid="order-card">
      <ImagePlaceholder className="aspect-[4/3] w-full" />
      <div className="flex flex-1 flex-col gap-1 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 truncate font-semibold" title={order.productName}>{order.productName}</h3>
          <OrderStatusBadge status={order.status} />
        </div>
        <p className="truncate text-sm text-muted-foreground" title={order.buyerName}>Comprador: {order.buyerName}</p>
        <p className="mt-1 text-2xl font-bold text-[#111827]">{formatBRL(order.salePrice)}</p>
        <p className="text-xs text-muted-foreground">Venda em {formatDateBR(order.saleDate)}</p>
        {order.completedAt && <p className="text-xs text-muted-foreground">Concluída em {formatDateTimeBR(order.completedAt)}</p>}
        {order.cancelledAt && <p className="text-xs text-muted-foreground">Cancelada em {formatDateTimeBR(order.cancelledAt)}</p>}
        {order.cancellationReason && <p className="line-clamp-2 text-xs text-red-700">Motivo: {order.cancellationReason}</p>}
        <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
          <Button size="sm" variant="outline" render={<Link href={`/admin/vendas/${order.id}`} />}><Eye size={14} aria-hidden /> Detalhes</Button>
          {canEdit(order.status) && <Button size="sm" variant="outline" render={<Link href={`/admin/vendas/${order.id}/editar`} />}><Pencil size={14} aria-hidden /> Editar</Button>}
          <OrderStatusActions size="sm" orderId={order.id} status={order.status} productName={order.productName} onChanged={onChanged} />
        </div>
      </div>
    </li>
  );
}
