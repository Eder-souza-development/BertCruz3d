// Formulário 'esqueci a senha'. A resposta é sempre a mesma, exista ou não o e-mail (evita descobrir contas).
"use client";
import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordResetAction, type FormState } from "@/modules/auth/actions";
import { Alert, btnCls, inputCls } from "./auth-card";

export function RecoveryForm({ linkError }: { linkError: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordResetAction, {});
  return (
    <form action={action} className="space-y-4">
      {linkError && <Alert kind="error">Link inválido ou expirado. Solicite um novo.</Alert>}
      {state.error && <Alert kind="error">{state.error}</Alert>}
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      <div className="space-y-1">
        <label htmlFor="f-email" className="block text-sm font-medium text-slate-700">E-mail <span aria-hidden className="text-red-600">*</span></label>
        <input id="f-email" name="email" type="email" required autoComplete="username" className={inputCls} />
      </div>
      <button type="submit" disabled={pending} className={btnCls}>{pending ? "Enviando..." : "Enviar link de recuperação"}</button>
      <p className="text-center text-sm"><Link href="/admin/login" className="text-blue-600 hover:underline">Voltar ao login</Link></p>
    </form>
  );
}
