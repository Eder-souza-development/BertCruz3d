// Campo de valor em reais controlado pelo formulário: mostra 1.234,56 e entrega o decimal seguro (1234.56).
"use client";
import { useState } from "react";
import { FormInput } from "@/components/forms/fields";
import { maskMoney } from "@/lib/format";

/** Campo monetario controlado: exibe 1.234,56 e entrega o decimal seguro (1234.56) ao formulario. */
export function MoneyField({ id, label, value, onChange, error, required }: { id: string; label: string; value: string; onChange: (decimal: string) => void; error?: string; required?: boolean }) {
  const [text, setText] = useState(value ? maskMoney(value.replace(".", "")).text : "");
  return (
    <FormInput id={id} label={label} error={error} required={required} inputMode="numeric" autoComplete="off" placeholder="0,00" value={text}
      onChange={(e) => { const m = maskMoney(e.target.value); setText(m.text); onChange(m.decimal); }} />
  );
}
