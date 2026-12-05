import { EmptyState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";

export const metadata = { title: "Configurações - BertCruz3D" };

export default function Page() {
  return (
    <>
      <PageHeader title="Configurações" />
      <EmptyState title="Em construção" description="Esta tela será implementada na Etapa 5 (precificação) e Etapa 8 (backup)." />
    </>
  );
}
