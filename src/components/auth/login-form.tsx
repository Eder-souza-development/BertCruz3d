// Formulário de login que chama a Server Action de login. Não há "esqueci a senha" por e-mail:
// a senha é redefinida pelo administrador do servidor com `npm run admin:reset-password` (veja docs/OPERACAO.md).
"use client";
import { useActionState } from "react";
import { loginAction, type FormState } from "@/modules/auth/actions";
import { PasswordInput } from "@/components/forms/password-input";
import { Alert, btnCls, inputCls } from "./auth-card";

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <form action={action} className="space-y-4" noValidate={false}>
      {state.error && <Alert kind="error">{state.error}</Alert>}
      <div className="space-y-1">
        <label htmlFor="f-email" className="block text-sm font-medium text-slate-700">E-mail <span aria-hidden className="text-red-600">*</span></label>
        <input id="f-email" name="email" type="email" required autoComplete="username" className={inputCls} />
      </div>
      <PasswordInput name="password" label="Senha" autoComplete="current-password" />
      <button type="submit" disabled={pending} className={btnCls}>{pending ? "Entrando..." : "Entrar"}</button>
    </form>
  );
}
