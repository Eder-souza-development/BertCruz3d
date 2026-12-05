// Botões de ação da página de detalhes (editar e mudar status).
"use client";
import { Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { OrderDTO } from "@/modules/orders/service";
import { canEdit } from "@/modules/orders/transitions";
import { OrderStatusActions } from "./order-status-actions";

export function OrderDetailsActions({ order }: { order: OrderDTO }) {
  const router = useRouter();
  return (
    <>
      {canEdit(order.status) && <Button variant="outline" render={<Link href={`/admin/vendas/${order.id}/editar`} />}><Pencil size={16} aria-hidden /> Editar</Button>}
      <OrderStatusActions orderId={order.id} status={order.status} productName={order.productName} onChanged={() => router.refresh()} />
    </>
  );
}
