import { EmptyState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";

export const metadata = { title: "Nova venda - BertCruz3D" };

export default function Page() {
  return (
    <>
      <PageHeader title="Nova venda" />
      <EmptyState title="Em construção" description="Esta tela será implementada na Etapa 6." />
    </>
  );
}
