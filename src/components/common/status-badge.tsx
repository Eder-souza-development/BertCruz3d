// Selo de status da venda (texto + ícone + cor: nunca só a cor, por acessibilidade).
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export type OrderStatusValue = "PENDING" | "COMPLETED" | "CANCELLED";
const MAP = {
  PENDING: { label: "A fazer", cls: "border-amber-300 bg-amber-50 text-amber-800", Icon: Clock },
  COMPLETED: { label: "Concluída", cls: "border-green-300 bg-green-50 text-green-800", Icon: CheckCircle2 },
  CANCELLED: { label: "Cancelada", cls: "border-red-300 bg-red-50 text-red-800", Icon: XCircle },
} as const;

// Texto + icone + cor (nunca apenas cor).
export function OrderStatusBadge({ status }: { status: OrderStatusValue }) {
  const { label, cls, Icon } = MAP[status];
  return <Badge variant="outline" className={cls}><Icon size={12} aria-hidden /> {label}</Badge>;
}
