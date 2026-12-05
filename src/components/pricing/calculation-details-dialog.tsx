// Janela com todos os parâmetros de um cálculo salvo.
"use client";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatBRL, formatDateTimeBR, formatPercent, formatPerGram, formatWeight } from "@/lib/format";
import type { CalculationDTO } from "@/modules/pricing/history/service";

export function CalculationDetailsDialog({ item, onClose, onCopy }: { item: CalculationDTO | null; onClose: () => void; onCopy: (i: CalculationDTO) => void }) {
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {item && (
          <>
            <DialogHeader>
              <DialogTitle>{item.productName}</DialogTitle>
              <DialogDescription>Snapshot do cálculo salvo em {formatDateTimeBR(item.createdAt)}. Não pode ser editado.</DialogDescription>
            </DialogHeader>
            <dl className="divide-y rounded-lg border text-sm">
              {([
                ["Peso utilizado", formatWeight(item.weightGrams)], ["Peso de referência", formatWeight(item.referenceWeight)],
                ["Preço de referência", formatBRL(item.referencePrice)], ["Percentual", formatPercent(item.percentage)],
                ["Preço por grama", formatPerGram(item.pricePerGram)], ["Preço mínimo sugerido", formatBRL(item.suggestedPrice)],
                ["Salvo por", item.createdByName],
              ] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between px-3 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            </dl>
            <Button variant="outline" onClick={() => onCopy(item)}><Copy size={16} aria-hidden /> Copiar resultado</Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
