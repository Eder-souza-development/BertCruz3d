// Autenticação do sistema (Better Auth + PostgreSQL via Prisma). SOMENTE servidor.
// - Login por e-mail e senha; o cadastro público é DESLIGADO (o único administrador é criado por script local).
// - Não expomos a rota HTTP do Better Auth (/api/auth/*): só usamos as chamadas de servidor (auth.api.*),
//   feitas pelas Server Actions de login/logout. Assim não existe nenhum endpoint público de autenticação além da tela de login.
// - A AUTORIZAÇÃO (ser ADMIN) não está aqui: está em src/modules/auth/session.ts (exige perfil ADMIN no banco).
import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db/prisma";

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("BETTER_AUTH_SECRET ausente ou curto demais (mínimo 32 caracteres). Veja o .env.example.");
  const baseURL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return betterAuth({
    appName: "BertCruz3D",
    baseURL,
    secret,
    trustedOrigins: [baseURL],
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    // Nomes dos modelos no Prisma (as tabelas no banco são user, session, account e verification).
    user: { modelName: "authUser" },
    session: { modelName: "authSession", expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    account: { modelName: "authAccount" },
    verification: { modelName: "authVerification" },
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8, maxPasswordLength: 128 },
    // Cookie "Secure" só quando o endereço público for HTTPS (em http://localhost o navegador o descartaria).
    advanced: { useSecureCookies: baseURL.startsWith("https://") },
    // nextCookies deve ser o ÚLTIMO plugin: grava os cookies de sessão nas Server Actions.
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;
/** Instância única, criada sob demanda (assim o `next build` não exige o segredo). */
export function getAuth() {
  instance ??= createAuth();
  return instance;
}
