// Lista de vendas COMPLETED (concluídas).
import { PageHeader } from "@/components/common/page-header";
import { OrdersList } from "@/components/orders/orders-list";

export const metadata = { title: "Vendas concluídas - BertCruz3D" };

export default function CompletedPage() {
  return (
    <>
      <PageHeader title="Vendas concluídas" description="Vendas marcadas como concluídas. Concluir não significa pagamento." />
      <OrdersList status="COMPLETED" emptyTitle="Nenhuma venda concluída" emptyHint="Vendas concluídas aparecerão aqui." />
    </>
  );
}
