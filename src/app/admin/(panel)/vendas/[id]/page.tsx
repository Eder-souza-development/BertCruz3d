import { PageHeader } from "@/components/common/page-header";
import { OrderDetails } from "@/components/orders/order-details";
import { OrderDetailsActions } from "@/components/orders/order-details-actions";
import { loadOrderForPage } from "@/modules/orders/page-data";

export const metadata = { title: "Detalhes da venda - BertCruz3D" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const order = await loadOrderForPage((await params).id);
  return (
    <>
      <PageHeader title="Detalhes da venda" actions={<OrderDetailsActions order={order} />} />
      <OrderDetails order={order} />
    </>
  );
}
