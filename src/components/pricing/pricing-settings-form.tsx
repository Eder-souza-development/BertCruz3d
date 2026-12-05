// Formulário do preço de referência (peso fixo em 100 g) com botão para restaurar o padrão R$ 55,00.
"use client";
import { RotateCcw, Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { CurrencyInput } from "@/components/forms/masked-inputs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/client-api";
import { formatBRL, formatDateTimeBR, formatPerGram } from "@/lib/format";
import type { PricingSettingsDTO } from "@/modules/settings/pricing-settings";

export function PricingSettingsForm({ initial }: { initial: PricingSettingsDTO }) {
  const [s, setS] = useState(initial);
  const [draft, setDraft] = useState(initial.referencePrice);
  const [fieldKey, setFieldKey] = useState(0);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const dirty = draft !== s.referencePrice;
  const perGram = draft && Number(draft) > 0 ? formatPerGram(String(Number(draft) / Number(s.referenceWeight))) : "—";

  const patch = async (json: unknown, okMsg: string) => {
    setSaving(true); setError(undefined);
    const r = await apiFetch<PricingSettingsDTO>("/api/settings/pricing", { method: "PATCH", json });
    setSaving(false);
    if (r.ok) { setS(r.data); setDraft(r.data.referencePrice); setFieldKey((k) => k + 1); setConfirmRestore(false); toast.success(okMsg); }
    else { setError(r.fieldErrors?.referencePrice ?? r.fieldErrors?._ ?? r.error); setConfirmRestore(false); }
  };

  return (
    <section aria-labelledby="pricing-title" className="rounded-xl border bg-white p-5">
      <h2 id="pricing-title" className="text-lg font-semibold">Precificação</h2>
      <p className="mt-1 text-sm text-muted-foreground">Define o preço de referência usado pela calculadora. Vendas e cálculos antigos não são alterados.</p>
      <form className="mt-5 grid max-w-2xl gap-5 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); if (dirty) void patch({ referencePrice: draft }, "Configuração salva."); }} noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="ref-weight">Peso de referência</Label>
          <Input id="ref-weight" value="100 g" readOnly disabled aria-describedby="ref-weight-hint" />
          <p id="ref-weight-hint" className="text-xs text-muted-foreground">Fixo.</p>
        </div>
        <div key={fieldKey}><CurrencyInput id="ref-price" name="referencePrice" label="Preço de referência (R$)" required defaultDecimal={s.referencePrice} error={error} onValueChange={setDraft} /></div>
        <div className="space-y-1.5">
          <Label>Valor por grama</Label>
          <p data-testid="price-per-gram" className="flex h-9 items-center rounded-lg bg-slate-50 px-3 text-sm font-medium">{perGram}</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-3">
          <Button type="submit" disabled={!dirty || !draft || saving}><Save size={16} aria-hidden /> {saving ? "Salvando..." : "Salvar"}</Button>
          <Button type="button" variant="outline" disabled={saving || s.referencePrice === "55.00"} onClick={() => setConfirmRestore(true)}><RotateCcw size={16} aria-hidden /> Restaurar padrão (R$ 55,00)</Button>
        </div>
      </form>
      <p className="mt-4 text-xs text-muted-foreground">Preço vigente: {formatBRL(s.referencePrice)} por {s.referenceWeight} g · Última alteração em {formatDateTimeBR(s.updatedAt)} por {s.updatedByName}.</p>
      <ConfirmDialog open={confirmRestore} onOpenChange={setConfirmRestore} title="Restaurar o preço padrão?"
        description="O preço de referência voltará para R$ 55,00 por 100 g. Cálculos e vendas já salvos não são alterados." confirmLabel="Restaurar" pending={saving}
        onConfirm={() => void patch({ restoreDefault: true }, "Preço padrão restaurado.")} />
    </section>
  );
}
