// Server Actions de autenticação: login (com limite de falhas) e saída.
// O login é feito no servidor (Better Auth) para os cookies de sessão ficarem consistentes e httpOnly.
// Recuperação de senha: não há e-mail; o administrador redefine pelo script local `npm run admin:reset-password`.
"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { clearFailures, isRateLimited, recordFailure } from "@/lib/rate-limit";
import { loginSchema } from "./schemas";

export type FormState = { error?: string; ok?: string; fieldErrors?: Record<string, string> };

// Janela (15 min) usada pelo limite de tentativas de login.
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
  // Só quem tem perfil ADMIN chega a receber uma sessão: confere ANTES de entrar (e de novo depois, por segurança).
  const known = await prisma.authUser.findUnique({ where: { email }, include: { profile: true } });
  if (!known?.profile || known.profile.role !== "ADMIN") {
    recordFailure(key);
    return generic;
  }
  let userId: string;
  try {
    const res = await getAuth().api.signInEmail({ body: { email, password }, headers: await headers() });
    userId = res.user.id;
  } catch {
    recordFailure(key);
    return generic;
  }
  const profile = await prisma.profile.findUnique({ where: { authUserId: userId } });
  if (!profile || profile.role !== "ADMIN") {
    await prisma.authSession.deleteMany({ where: { userId } }); // sessão recém-criada de quem não é administrador
    recordFailure(key);
    return generic;
  }
  clearFailures(key);
  redirect("/admin/dashboard");
}

/** Encerra a sessão (apaga o registro no banco e o cookie) e volta ao login. */
export async function logoutAction(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() }).catch(() => undefined);
  redirect("/admin/login");
}
