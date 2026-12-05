// Lista de vendas CANCELLED (somente consulta; podem ser restauradas).
import { PageHeader } from "@/components/common/page-header";
import { OrdersList } from "@/components/orders/orders-list";

export const metadata = { title: "Vendas canceladas - BertCruz3D" };

export default function CancelledPage() {
  return (
    <>
      <PageHeader title="Vendas canceladas" description="Vendas canceladas ficam preservadas, somente para consulta. Restaure uma venda para editá-la." />
      <OrdersList status="CANCELLED" emptyTitle="Nenhuma venda cancelada" />
    </>
  );
}
