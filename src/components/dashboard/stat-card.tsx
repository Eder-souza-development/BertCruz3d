// Cartão de um indicador (rótulo, valor e dica).
import type { LucideIcon } from "lucide-react";

export function StatCard({ label, value, hint, Icon, testId }: { label: string; value: string; hint?: string; Icon: LucideIcon; testId: string }) {
  return (
    <div className="min-w-0 rounded-xl border bg-white p-4" data-testid={testId}>
      <div className="flex items-center justify-between text-sm text-muted-foreground"><span>{label}</span><Icon size={16} aria-hidden /></div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-[#111827]" data-testid={`${testId}-value`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
