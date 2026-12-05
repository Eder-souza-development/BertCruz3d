import Link from "next/link";
import { ErrorState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";
import { OrderForm } from "@/components/orders/order-form";
import { Button } from "@/components/ui/button";
import { loadOrderForPage } from "@/modules/orders/page-data";
import { canEdit } from "@/modules/orders/transitions";

export const metadata = { title: "Editar venda - BertCruz3D" };

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const order = await loadOrderForPage((await params).id);
  return (
    <>
      <PageHeader title="Editar venda" description={order.productName} />
      {canEdit(order.status) ? <OrderForm mode="edit" order={order} /> : (
        <ErrorState title="Venda cancelada" description="Vendas canceladas não podem ser editadas. Restaure a venda para liberar a edição."
          action={<Button render={<Link href={`/admin/vendas/${order.id}`} />}>Ver detalhes</Button>} />
      )}
    </>
  );
}
