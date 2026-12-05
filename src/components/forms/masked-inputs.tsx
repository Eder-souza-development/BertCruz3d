"use client";
import { useState } from "react";
import { maskMoney } from "@/lib/format";
import { FormInput } from "./fields";

/** Valor monetario: exibe 1.234,56 e envia o decimal seguro (1234.56) em um input hidden. */
export function CurrencyInput({ id, name, label, error, defaultDecimal = "", required }: { id: string; name: string; label: string; error?: string; defaultDecimal?: string; required?: boolean }) {
  const init = defaultDecimal ? maskMoney(defaultDecimal.replace(".", "")) : { text: "", decimal: "" };
  const [v, setV] = useState(init);
  return (
    <>
      <FormInput id={id} label={label} error={error} required={required} inputMode="numeric" autoComplete="off" placeholder="0,00" value={v.text}
        onChange={(e) => setV(maskMoney(e.target.value))} />
      <input type="hidden" name={name} value={v.decimal} />
    </>
  );
}

/** Peso em gramas: aceita virgula ou ponto, ate 3 casas; envia string decimal com ponto. */
export function WeightInput({ id, name, label, error, required }: { id: string; name: string; label: string; error?: string; required?: boolean }) {
  const [text, setText] = useState("");
  const clean = (s: string) => { const t = s.replace(/[^\d.,]/g, "").replace(",", "."); const [i, ...f] = t.split("."); return f.length ? `${i}.${f.join("").slice(0, 3)}` : i; };
  return (
    <>
      <FormInput id={id} label={label} error={error} required={required} inputMode="decimal" autoComplete="off" placeholder="0,000"
        value={text.replace(".", ",")} onChange={(e) => setText(clean(e.target.value))} />
      <input type="hidden" name={name} value={text} />
    </>
  );
}
