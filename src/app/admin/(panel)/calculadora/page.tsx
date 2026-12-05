// Página da calculadora de preços por peso.
import { PageHeader } from "@/components/common/page-header";
import { Calculator } from "@/components/pricing/calculator";

export const metadata = { title: "Calculadora - BertCruz3D" };

export default function CalculatorPage() {
  return (
    <>
      <PageHeader title="Calculadora de preços" description="Calcula o preço mínimo sugerido de uma impressão 3D conforme o peso de filamento. Não cria vendas." />
      <Calculator />
    </>
  );
}
