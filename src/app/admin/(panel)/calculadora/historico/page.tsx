// Página do histórico de cálculos salvos (busca, ordenação, período, detalhes e exclusão).
import { PageHeader } from "@/components/common/page-header";
import { HistoryView } from "@/components/pricing/history-view";

export const metadata = { title: "Histórico de cálculos - BertCruz3D" };

export default function HistoryPage() {
  return (
    <>
      <PageHeader title="Histórico de cálculos" description="Cálculos salvos manualmente. Cada registro preserva os parâmetros usados na época." />
      <HistoryView />
    </>
  );
}
