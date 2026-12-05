// Botões e diálogos de Concluir, Cancelar (motivo opcional), Reabrir e Restaurar.
"use client";
import { CheckCircle2, RotateCcw, Undo2, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/client-api";
import type { OrderStatus } from "@/modules/orders/transitions";

type Kind = "complete" | "cancel" | "reopen" | "restore";
const CONFIG: Record<Kind, { to: OrderStatus; title: string; confirm: string; ok: string; description: string; destructive?: boolean }> = {
  complete: { to: "COMPLETED", title: "Concluir venda?", confirm: "Concluir", ok: "Venda concluída.", description: "A venda será marcada como concluída e a data de conclusão será registrada. Concluir não significa pagamento." },
  cancel: { to: "CANCELLED", title: "Cancelar venda?", confirm: "Cancelar venda", ok: "Venda cancelada.", destructive: true, description: "A venda será marcada como cancelada, sem edição enquanto estiver cancelada. Dados e imagens são preservados e você poderá restaurá-la. Cancelar não significa estorno." },
  reopen: { to: "PENDING", title: "Reabrir venda?", confirm: "Reabrir", ok: "Venda reaberta.", description: "A venda voltará para A fazer e a data de conclusão será removida. Dados e imagens são preservados." },
  restore: { to: "PENDING", title: "Restaurar venda cancelada?", confirm: "Restaurar", ok: "Venda restaurada.", description: "A venda voltará para A fazer, e a data e o motivo do cancelamento serão removidos. A edição será liberada." },
};

const BUTTONS: Record<OrderStatus, { kind: Kind; label: string; Icon: typeof CheckCircle2; danger?: boolean }[]> = {
  PENDING: [{ kind: "complete", label: "Concluir", Icon: CheckCircle2 }, { kind: "cancel", label: "Cancelar", Icon: XCircle, danger: true }],
  COMPLETED: [{ kind: "reopen", label: "Reabrir", Icon: Undo2 }],
  CANCELLED: [{ kind: "restore", label: "Restaurar", Icon: RotateCcw }],
};

export function OrderStatusActions({ orderId, status, productName, onChanged, size = "default" }: { orderId: string; status: OrderStatus; productName: string; onChanged: () => void; size?: "default" | "sm" }) {
  const [kind, setKind] = useState<Kind | null>(null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const cfg = kind ? CONFIG[kind] : null;

  const run = async () => {
    if (!cfg || pending) return;
    setPending(true);
    const r = await apiFetch(`/api/orders/${orderId}/status`, { method: "PATCH", json: { to: cfg.to, ...(kind === "cancel" && reason.trim() ? { reason } : {}) } });
    setPending(false);
    if (r.ok) toast.success(cfg.ok); else toast.error(r.error);
    setKind(null); setReason("");
    onChanged(); // tambem apos conflito, para refletir o estado real
  };

  return (
    <>
      {BUTTONS[status].map(({ kind: k, label, Icon, danger }) => (
        <Button key={k} size={size} variant={danger ? "outline" : "default"} className={danger ? "border-red-300 text-red-700 hover:bg-red-50" : ""}
          onClick={() => setKind(k)} aria-label={`${label} venda ${productName}`}><Icon size={16} aria-hidden /> {label}</Button>
      ))}
      <ConfirmDialog open={!!kind} onOpenChange={(o) => { if (!o && !pending) { setKind(null); setReason(""); } }} title={cfg?.title ?? ""} description={cfg?.description ?? ""}
        confirmLabel={cfg?.confirm} destructive={cfg?.destructive} pending={pending} onConfirm={run}>
        {kind === "cancel" && (
          <div className="space-y-1.5">
            <label htmlFor="cancel-reason" className="text-sm font-medium">Motivo (opcional)</label>
            <Textarea id="cancel-reason" value={reason} maxLength={2000} onChange={(e) => setReason(e.target.value)} rows={3} />
          </div>
        )}
      </ConfirmDialog>
    </>
  );
}
