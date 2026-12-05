// Página de cadastro de uma nova venda (com envio opcional de imagens).
import { PageHeader } from "@/components/common/page-header";
import { OrderForm } from "@/components/orders/order-form";

export const metadata = { title: "Nova venda - BertCruz3D" };

export default function NewOrderPage() {
  return (
    <>
      <PageHeader title="Nova venda" description="Registre manualmente uma venda negociada externamente. Cada venda possui um produto." />
      <OrderForm mode="create" />
    </>
  );
}
