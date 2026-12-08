// Itens do menu lateral (rótulo, rota, ícone), agrupados por seção.
import { Calculator, CheckCircle2, ClipboardList, History, LayoutDashboard, Megaphone, PlusCircle, Settings, XCircle, type LucideIcon } from "lucide-react";

export type NavItem = { label: string; href: string; icon: LucideIcon };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  { title: "Visão geral", items: [{ label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard }] },
  {
    title: "Precificação",
    items: [
      { label: "Calculadora", href: "/admin/calculadora", icon: Calculator },
      { label: "Histórico de cálculos", href: "/admin/calculadora/historico", icon: History },
    ],
  },
  {
    title: "Vendas",
    items: [
      { label: "Nova venda", href: "/admin/vendas/nova", icon: PlusCircle },
      { label: "Vendas a fazer", href: "/admin/vendas/a-fazer", icon: ClipboardList },
      { label: "Vendas concluídas", href: "/admin/vendas/concluidas", icon: CheckCircle2 },
      { label: "Vendas canceladas", href: "/admin/vendas/canceladas", icon: XCircle },
    ],
  },
  { title: "Sistema", items: [{ label: "SEO e Marketing", href: "/admin/seo", icon: Megaphone }, { label: "Configurações", href: "/admin/configuracoes", icon: Settings }] },
];
