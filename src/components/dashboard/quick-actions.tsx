// Atalhos do dashboard: nova venda, calculadora e as três listas.
import Link from "next/link";
import { Calculator, CheckCircle2, Clock, Plus, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DashboardQuickActions() {
  return (
    <nav aria-label="Atalhos" className="flex flex-wrap gap-2" data-testid="quick-actions">
      <Button render={<Link href="/admin/vendas/nova" />}><Plus size={16} aria-hidden /> Nova venda</Button>
      <Button variant="outline" render={<Link href="/admin/calculadora" />}><Calculator size={16} aria-hidden /> Calculadora</Button>
      <Button variant="outline" render={<Link href="/admin/vendas/a-fazer" />}><Clock size={16} aria-hidden /> A fazer</Button>
      <Button variant="outline" render={<Link href="/admin/vendas/concluidas" />}><CheckCircle2 size={16} aria-hidden /> Concluídas</Button>
      <Button variant="outline" render={<Link href="/admin/vendas/canceladas" />}><XCircle size={16} aria-hidden /> Canceladas</Button>
    </nav>
  );
}
