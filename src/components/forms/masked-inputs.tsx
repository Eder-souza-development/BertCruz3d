// Campos com máscara: valor em reais (1.234,56) e peso em gramas; enviam sempre o decimal seguro.
"use client";
import { useState } from "react";
import { maskMoney } from "@/lib/format";
import { FormInput } from "./fields";

/** Valor monetario: exibe 1.234,56 e envia o decimal seguro (1234.56) em um input hidden. */
export function CurrencyInput({ id, name, label, error, defaultDecimal = "", required, onValueChange }: {
  id: string; name: string; label: string; error?: string; defaultDecimal?: string; required?: boolean; onValueChange?: (decimal: string) => void;
}) {
  const [v, setV] = useState(defaultDecimal ? maskMoney(defaultDecimal.replace(".", "")) : { text: "", decimal: "" });
  return (
    <>
      <FormInput id={id} label={label} error={error} required={required} inputMode="numeric" autoComplete="off" placeholder="0,00" value={v.text}
        onChange={(e) => { const m = maskMoney(e.target.value); setV(m); onValueChange?.(m.decimal); }} />
      <input type="hidden" name={name} value={v.decimal} />
    </>
  );
}

/** Peso em gramas: aceita virgula ou ponto, ate 3 casas; envia string decimal com ponto. */
export function WeightInput({ id, name, label, error, required, onValueChange }: {
  id: string; name: string; label: string; error?: string; required?: boolean; onValueChange?: (decimal: string) => void;
}) {
  const [text, setText] = useState("");
  const clean = (s: string) => { const t = s.replace(/[^\d.,]/g, "").replace(",", "."); const [i, ...f] = t.split("."); return f.length ? `${i}.${f.join("").slice(0, 3)}` : i; };
  return (
    <>
      <FormInput id={id} label={label} error={error} required={required} inputMode="decimal" autoComplete="off" placeholder="0,000"
        value={text.replace(".", ",")} onChange={(e) => { const c = clean(e.target.value); setText(c); onValueChange?.(c); }} />
      <input type="hidden" name={name} value={text} />
    </>
  );
}
