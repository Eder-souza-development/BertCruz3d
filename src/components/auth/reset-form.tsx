// Formulário de nova senha após o link de recuperação.
"use client";
import { useActionState } from "react";
import { updatePasswordAction, type FormState } from "@/modules/auth/actions";
import { PasswordInput } from "@/components/forms/password-input";
import { Alert, btnCls } from "./auth-card";

export function ResetForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePasswordAction, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <Alert kind="error">{state.error}</Alert>}
      <PasswordInput name="password" label="Nova senha" autoComplete="new-password" error={state.fieldErrors?.password} />
      <PasswordInput name="confirm" label="Confirmar nova senha" autoComplete="new-password" error={state.fieldErrors?.confirm} />
      <button type="submit" disabled={pending} className={btnCls}>{pending ? "Salvando..." : "Redefinir senha"}</button>
    </form>
  );
}
