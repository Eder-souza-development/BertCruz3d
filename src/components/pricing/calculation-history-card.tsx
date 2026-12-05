// Cartão de um cálculo no histórico (nome, peso, preço e data).
import { Copy, Eye, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBRL, formatDateTimeBR, formatWeight } from "@/lib/format";
import type { CalculationDTO } from "@/modules/pricing/history/service";

export function CalculationHistoryCard({ item, onView, onCopy, onDelete }: { item: CalculationDTO; onView: () => void; onCopy: () => void; onDelete: () => void }) {
  return (
    <li className="flex flex-col justify-between rounded-xl border bg-white p-4">
      <div>
        <h3 className="truncate font-semibold" title={item.productName}>{item.productName}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTimeBR(item.createdAt)}</p>
        <p className="mt-3 text-sm text-muted-foreground">{formatWeight(item.weightGrams)} · ref. {formatBRL(item.referencePrice)}/{formatWeight(item.referenceWeight)}</p>
        <p className="mt-1 text-2xl font-bold text-[#111827]">{formatBRL(item.suggestedPrice)}</p>
      </div>
      <div className="mt-4 flex gap-1.5">
        <Button size="sm" variant="outline" onClick={onView}><Eye size={14} aria-hidden /> Detalhes</Button>
        <Button size="sm" variant="ghost" onClick={onCopy} aria-label={`Copiar cálculo ${item.productName}`}><Copy size={14} aria-hidden /></Button>
        <Button size="sm" variant="ghost" onClick={onDelete} aria-label={`Excluir cálculo ${item.productName}`} className="ml-auto text-red-600 hover:text-red-700"><Trash2 size={14} aria-hidden /></Button>
      </div>
    </li>
  );
}
