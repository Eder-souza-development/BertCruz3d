import { EmptyState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";

export const metadata = { title: "Vendas canceladas - BertCruz3D" };

export default function Page() {
  return (
    <>
      <PageHeader title="Vendas canceladas" />
      <EmptyState title="Em construção" description="Esta tela será implementada na Etapa 6." />
    </>
  );
}
