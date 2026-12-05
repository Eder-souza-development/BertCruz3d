// Detalhes de uma venda: dados, ações de status e gerenciador de imagens (somente leitura se cancelada).
import { PageHeader } from "@/components/common/page-header";
import { ImageManager } from "@/components/images/image-manager";
import { OrderDetails } from "@/components/orders/order-details";
import { OrderDetailsActions } from "@/components/orders/order-details-actions";
import { listImages } from "@/modules/orders/images/service";
import { loadOrderForPage } from "@/modules/orders/page-data";
import { canEdit } from "@/modules/orders/transitions";

export const metadata = { title: "Detalhes da venda - BertCruz3D" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const order = await loadOrderForPage((await params).id);
  const images = await listImages(order.id);
  return (
    <>
      <PageHeader title="Detalhes da venda" actions={<OrderDetailsActions order={order} />} />
      <OrderDetails order={order} images={<ImageManager key={order.status} orderId={order.id} initial={images} readOnly={!canEdit(order.status)} />} />
    </>
  );
}
