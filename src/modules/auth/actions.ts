// Server Actions de autenticação: login (com limite de falhas), pedido de recuperação de senha (com limite), nova senha e saída.
// O login é feito no servidor para os cookies ficarem consistentes.
"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { clearFailures, isRateLimited, rateLimit, recordFailure } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginSchema, newPasswordSchema, recoverySchema } from "./schemas";

export type FormState = { error?: string; ok?: string; fieldErrors?: Record<string, string> };

// Cookie marcado no callback do link de e-mail; sem ele a tela de nova senha não aceita alterações.
const RECOVERY_COOKIE = "bc_recovery";
// Janela (15 min) usada pelos limites de tentativas de login e de pedidos de recuperação.
const WINDOW = 15 * 60 * 1000;

// IP aproximado do cliente (usado só para o limite de tentativas; atrás de proxy vem em x-forwarded-for).
async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/** Login: valida os campos, limita falhas (5 por IP+e-mail em 15 min) e só entra quem tem perfil ADMIN. */
export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password } = parsed.data;

  const key = `login:${await clientIp()}:${email}`;
  if (isRateLimited(key, 5, WINDOW)) {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  }

  // Mensagem única para qualquer falha: não revela se o e-mail existe.
  const generic = { error: "E-mail ou senha inválidos." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) { recordFailure(key); return generic; }

  const profile = await prisma.profile.findUnique({ where: { authUserId: data.user.id } });
  if (!profile || profile.role !== "ADMIN") {
    await supabase.auth.signOut();
    recordFailure(key);
    return generic; // autenticado mas nao e administrador
  }
  clearFailures(key);
  redirect("/admin/dashboard");
}

/** Encerra a sessão e volta ao login. */
export async function logoutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}

/** Pede o e-mail de recuperação. A resposta é idêntica exista ou não o e-mail, e mesmo quando o limite é atingido. */
export async function requestPasswordResetAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = recoverySchema.safeParse({ email: form.get("email") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const message = "Se o e-mail estiver cadastrado, enviaremos um link de recuperação.";
  if (!rateLimit(`recovery:${await clientIp()}`, 3, WINDOW)) return { ok: message }; // sem revelar o bloqueio

  const supabase = await createSupabaseServerClient();
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${base}/admin/auth/callback` });
  return { ok: message };
}

/** Define a nova senha. Exige o cookie do fluxo de recuperação E uma sessão de administrador válida (aberta pelo link do e-mail). */
export async function updatePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const store = await cookies();
  if (store.get(RECOVERY_COOKIE)?.value !== "1") {
    return { error: "Link de recuperação inválido ou expirado. Solicite um novo." };
  }
  const parsed = newPasswordSchema.safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { fieldErrors };
  }

  const supabase = await createSupabaseServerClient();
  const { data: u } = await supabase.auth.getUser();
  const profile = u.user ? await prisma.profile.findUnique({ where: { authUserId: u.user.id } }) : null;
  if (!u.user || !profile || profile.role !== "ADMIN") {
    return { error: "Link de recuperação inválido ou expirado. Solicite um novo." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "Não foi possível atualizar a senha. Tente novamente com outra senha." };

  // Senha trocada: consome o cookie e encerra a sessão temporária, obrigando a entrar de novo com a nova senha.
  store.delete(RECOVERY_COOKIE);
  await supabase.auth.signOut();
  redirect("/admin/login?senha=alterada");
}
