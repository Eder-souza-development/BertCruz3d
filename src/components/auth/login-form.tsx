// Formulário de login (react-hook-form + Zod) que chama a Server Action de login.
"use client";
import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type FormState } from "@/modules/auth/actions";
import { PasswordInput } from "@/components/forms/password-input";
import { Alert, btnCls, inputCls } from "./auth-card";

export function LoginForm({ passwordChanged }: { passwordChanged: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <form action={action} className="space-y-4" noValidate={false}>
      {passwordChanged && <Alert kind="ok">Senha alterada com sucesso. Entre com a nova senha.</Alert>}
      {state.error && <Alert kind="error">{state.error}</Alert>}
      <div className="space-y-1">
        <label htmlFor="f-email" className="block text-sm font-medium text-slate-700">E-mail <span aria-hidden className="text-red-600">*</span></label>
        <input id="f-email" name="email" type="email" required autoComplete="username" className={inputCls} />
      </div>
      <PasswordInput name="password" label="Senha" autoComplete="current-password" />
      <button type="submit" disabled={pending} className={btnCls}>{pending ? "Entrando..." : "Entrar"}</button>
      <p className="text-center text-sm"><Link href="/admin/recuperar-senha" className="text-blue-600 hover:underline">Esqueci minha senha</Link></p>
    </form>
  );
}
