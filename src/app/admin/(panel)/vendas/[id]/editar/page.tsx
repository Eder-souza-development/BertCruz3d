// Edição de uma venda PENDING/COMPLETED: formulário + gerenciador de imagens. Vendas canceladas não podem ser editadas.
import Link from "next/link";
import { ErrorState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";
import { ImageManager } from "@/components/images/image-manager";
import { OrderForm } from "@/components/orders/order-form";
import { Button } from "@/components/ui/button";
import { listImages } from "@/modules/orders/images/service";
import { loadOrderForPage } from "@/modules/orders/page-data";
import { canEdit } from "@/modules/orders/transitions";

export const metadata = { title: "Editar venda - BertCruz3D" };

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const order = await loadOrderForPage((await params).id);
  return (
    <>
      <PageHeader title="Editar venda" description={order.productName} />
      {canEdit(order.status) ? (
        <div className="max-w-3xl space-y-6">
          <OrderForm mode="edit" order={order} />
          <div className="rounded-xl border bg-white p-5"><ImageManager orderId={order.id} initial={await listImages(order.id)} readOnly={false} /></div>
        </div>
      ) : (
        <ErrorState title="Venda cancelada" description="Vendas canceladas não podem ser editadas. Restaure a venda para liberar a edição."
          action={<Button render={<Link href={`/admin/vendas/${order.id}`} />}>Ver detalhes</Button>} />
      )}
    </>
  );
}
