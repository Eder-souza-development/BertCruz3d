// Resultado da calculadora: preço mínimo sugerido e a memória do cálculo (percentual do peso, preço por grama).
import { formatBRL, formatPercent, formatPerGram, formatWeight } from "@/lib/format";
import type { PriceCalculation } from "@/modules/pricing/calc";

export function CalculatorResult({ result }: { result: PriceCalculation }) {
  const rows: [string, string][] = [
    ["Peso utilizado", formatWeight(result.weightGrams)],
    ["Peso de referência", formatWeight(result.referenceWeight)],
    ["Preço de referência", formatBRL(result.referencePrice)],
    ["Percentual do peso", formatPercent(result.percentage)],
    ["Preço por grama", formatPerGram(result.pricePerGram)],
  ];
  return (
    <div className="space-y-4" aria-live="polite">
      <div className="rounded-xl bg-[var(--brand-navy)] p-5 text-white">
        <p className="text-sm text-slate-300">Preço mínimo sugerido</p>
        <p data-testid="suggested-price" className="mt-1 text-4xl font-bold tracking-tight text-[var(--brand-cyan)]">{formatBRL(result.suggestedPrice)}</p>
      </div>
      <dl className="divide-y rounded-xl border bg-white text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between px-4 py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">O percentual representa a proporção do peso, não margem de lucro. O valor é um preço mínimo comercial sugerido, não comprova lucro.</p>
    </div>
  );
}
