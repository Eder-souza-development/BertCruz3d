// Botão 'Tornar principal' (ou selo de principal).
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrimaryImageSelector({ isPrimary, onSelect, disabled, label }: { isPrimary: boolean; onSelect: () => void; disabled?: boolean; label: string }) {
  if (isPrimary) return <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800"><Star size={12} aria-hidden fill="currentColor" /> Principal</span>;
  return <Button type="button" size="sm" variant="outline" onClick={onSelect} disabled={disabled} aria-label={`Definir ${label} como principal`}><Star size={12} aria-hidden /> Tornar principal</Button>;
}
