// Sessão e autorização: getCurrentAdmin confirma a sessão no Better Auth E exige um perfil ADMIN no banco.
// requireAdmin (páginas) e requireAdminApi (APIs) são as portas de entrada usadas em todo o sistema.
import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";

export type AdminContext = { authUserId: string; profileId: string; fullName: string; email: string };

/** Valida a sessão (cookie assinado + registro no banco, não expirado) E exige perfil com role ADMIN. Retorna null caso contrário. */
export async function getCurrentAdmin(): Promise<AdminContext | null> {
  const h = await headers(); // lê os cabeçalhos primeiro: torna a página dinâmica (nunca pré-renderizada no build)
  const session = await getAuth().api.getSession({ headers: h });
  if (!session?.user) return null;
  const profile = await prisma.profile.findUnique({ where: { authUserId: session.user.id } });
  if (!profile || profile.role !== "ADMIN") return null;
  return { authUserId: session.user.id, profileId: profile.id, fullName: profile.fullName, email: session.user.email ?? "" };
}

/** Para paginas/Server Actions administrativas. */
export async function requireAdmin(): Promise<AdminContext> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/** Para Route Handlers: retorna admin ou Response 401. */
export async function requireAdminApi(): Promise<{ admin: AdminContext } | { response: Response }> {
  const admin = await getCurrentAdmin();
  if (!admin) return { response: Response.json({ error: "Não autenticado." }, { status: 401 }) };
  return { admin };
}
