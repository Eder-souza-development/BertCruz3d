// Campo de senha com botão para mostrar/ocultar.
"use client";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export function PasswordInput(props: { name: string; label: string; autoComplete: string; error?: string }) {
  const [show, setShow] = useState(false);
  const id = `f-${props.name}`;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">{props.label} <span aria-hidden className="text-red-600">*</span></label>
      <div className="relative">
        <input id={id} name={props.name} type={show ? "text" : "password"} required autoComplete={props.autoComplete}
          aria-invalid={!!props.error} aria-describedby={props.error ? `${id}-err` : undefined}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30" />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Ocultar senha" : "Mostrar senha"}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 hover:text-slate-800">
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {props.error && <p id={`${id}-err`} className="text-sm text-red-600">{props.error}</p>}
    </div>
  );
}
