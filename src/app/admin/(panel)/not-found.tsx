// Tela 'não encontrado' em português para o painel.
import Link from "next/link";
import { ErrorState } from "@/components/common/states";
import { Button } from "@/components/ui/button";

export default function PanelNotFound() {
  return <ErrorState title="Registro não encontrado" description="O endereço acessado não existe ou o registro não está mais disponível."
    action={<Button render={<Link href="/admin/dashboard" />}>Ir para o Dashboard</Button>} />;
}
