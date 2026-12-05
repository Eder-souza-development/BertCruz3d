// Lista de vendas com status PENDING (a fazer).
import Link from "next/link";
import { PageHeader } from "@/components/common/page-header";
import { OrdersList } from "@/components/orders/orders-list";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Vendas a fazer - BertCruz3D" };

export default function PendingPage() {
  return (
    <>
      <PageHeader title="Vendas a fazer" description="Vendas registradas que ainda não foram concluídas." actions={<Button render={<Link href="/admin/vendas/nova" />}>Nova venda</Button>} />
      <OrdersList status="PENDING" emptyTitle="Nenhuma venda a fazer" emptyHint="Registre uma nova venda para vê-la aqui." />
    </>
  );
}
