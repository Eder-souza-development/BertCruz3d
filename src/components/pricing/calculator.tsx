// Tela da calculadora: simula ao digitar (no servidor), permite copiar o resultado e salvar no histórico com um nome.
"use client";
import { Copy, Eraser, History, Save } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FormInput } from "@/components/forms/fields";
import { WeightInput } from "@/components/forms/masked-inputs";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client-api";
import { formatBRL, formatWeight } from "@/lib/format";
import type { PriceCalculation } from "@/modules/pricing/calc";
import { CalculatorResult } from "./calculator-result";

// Peso aceito: número positivo com até 9 dígitos inteiros e 3 casas decimais, usando PONTO (o campo já converte a vírgula).
const VALID = /^\d{1,9}(\.\d{1,3})?$/;

export function Calculator() {
  // Estado da tela: nome da peça, peso digitado, resultado vindo do servidor e flags de salvamento.
  const [name, setName] = useState("");
  const [weight, setWeight] = useState("");
  const [result, setResult] = useState<PriceCalculation | null>(null);
  const [serverError, setServerError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Preenchido quando o preço de referência mudou entre a simulação e o salvamento: pede confirmação do novo valor.
  const [changed, setChanged] = useState<PriceCalculation | null>(null);
  // Mudar esta chave recria os campos (usado pelo botão Limpar).
  const [resetKey, setResetKey] = useState(0);
  const attemptId = useRef(crypto.randomUUID()); // idempotencia: mesmo id ate o sucesso ou nova edicao

  // Validacao local derivada na renderizacao; o calculo em si e sempre do servidor.
  const valid = VALID.test(weight) && Number(weight) > 0;
  const localError = weight && !valid ? "Informe um peso maior que zero, com até 3 casas decimais." : undefined;

  // Calculo no servidor com debounce; resposta antiga nunca sobrescreve a nova.
  useEffect(() => {
    if (!valid) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const r = await apiFetch<PriceCalculation>("/api/pricing/calculate", { method: "POST", json: { weightGrams: weight }, signal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { setResult(r.data); setServerError(undefined); } else { setResult(null); setServerError(r.fieldErrors?.weightGrams ?? r.error); }
    }, 300);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [weight, valid]);
  const error = localError ?? (valid ? serverError : undefined);

  // Qualquer edição invalida o "salvo" e gera um novo id de tentativa (um novo cálculo, não um reenvio).
  const edited = (fn: () => void) => { fn(); setSaved(false); attemptId.current = crypto.randomUUID(); };
  // Volta a tela ao estado inicial.
  const clear = () => { setName(""); setWeight(""); setResult(null); setServerError(undefined); setSaved(false); setResetKey((k) => k + 1); attemptId.current = crypto.randomUUID(); };

  // Copia "Nome — 250 g → R$ 137,50" para a área de transferência.
  const copy = async () => {
    if (!result) return;
    const text = `${name.trim() ? name.trim() + " — " : ""}${formatWeight(result.weightGrams)} → ${formatBRL(result.suggestedPrice)}`;
    try { await navigator.clipboard.writeText(text); toast.success("Resultado copiado."); } catch { toast.error("Não foi possível copiar."); }
  };

  // Salva no histórico. Envia o preço de referência que o usuário VIU; se o servidor tiver outro, devolve conflito para confirmação.
  const save = async (expected: string) => {
    if (!result || !valid || saving) return;
    setSaving(true);
    const r = await apiFetch<unknown>("/api/pricing/history", { method: "POST", json: { id: attemptId.current, productName: name, weightGrams: weight, expectedReferencePrice: expected } });
    setSaving(false);
    if (r.ok) { setSaved(true); setChanged(null); toast.success("Cálculo salvo no histórico."); return; }
    if (r.status === 409 && r.code === "SETTINGS_CHANGED") { setChanged((r.body as { current: PriceCalculation }).current); return; }
    toast.error(r.fieldErrors?.productName ?? r.error);
  };

  const shown = valid ? result : null;
  const canSave = !!shown && name.trim().length > 0 && !saving && !saved;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form className="space-y-5 rounded-xl border bg-white p-5" onSubmit={(e) => e.preventDefault()} noValidate>
        <FormInput id="calc-name" label="Nome da peça" hint="Opcional para simular; obrigatório para salvar." maxLength={150} value={name}
          onChange={(e) => edited(() => setName(e.target.value))} autoComplete="off" />
        <WeightInput key={resetKey} id="calc-weight" name="weightGrams" label="Peso utilizado (g)" required error={error}
          onValueChange={(v) => edited(() => setWeight(v))} />
        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" variant="outline" onClick={clear}><Eraser size={16} aria-hidden /> Limpar</Button>
          <Button type="button" variant="outline" onClick={copy} disabled={!shown}><Copy size={16} aria-hidden /> Copiar resultado</Button>
          <Button type="button" onClick={() => shown && save(shown.referencePrice)} disabled={!canSave}><Save size={16} aria-hidden /> {saving ? "Salvando..." : saved ? "Salvo" : "Salvar cálculo"}</Button>
        </div>
        {shown && !name.trim() && <p className="text-xs text-muted-foreground">Informe o nome da peça para salvar o cálculo.</p>}
        <Link href="/admin/calculadora/historico" className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"><History size={16} aria-hidden /> Ver histórico de cálculos</Link>
      </form>

      <div>
        {shown ? <CalculatorResult result={shown} /> : (
          <div className="flex h-full min-h-48 items-center justify-center rounded-xl border border-dashed bg-white p-6 text-center text-sm text-muted-foreground">
            Informe o peso utilizado para ver o preço mínimo sugerido.
          </div>
        )}
      </div>

      <ConfirmDialog open={!!changed} onOpenChange={(o) => !o && setChanged(null)} title="O preço de referência foi alterado"
        description={changed ? `Com a referência atual de ${formatBRL(changed.referencePrice)} por ${formatWeight(changed.referenceWeight)}, o novo preço mínimo sugerido é ${formatBRL(changed.suggestedPrice)}. Deseja salvar com este valor?` : ""}
        confirmLabel="Salvar com o novo valor" pending={saving}
        onConfirm={() => { if (changed) { setResult(changed); void save(changed.referencePrice); } }} />
    </div>
  );
}
