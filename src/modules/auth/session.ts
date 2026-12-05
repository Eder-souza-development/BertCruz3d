// Sessão e autorização: getCurrentAdmin confirma o usuário no Supabase (auth.getUser) E exige um perfil ADMIN no banco.
// requireAdmin (páginas) e requireAdminApi (APIs) são as portas de entrada usadas em todo o sistema.
import "server-only";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdminContext = { authUserId: string; profileId: string; fullName: string; email: string };

/** Valida sessao no servidor de Auth E exige perfil com role ADMIN. Retorna null caso contrario. */
export async function getCurrentAdmin(): Promise<AdminContext | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const profile = await prisma.profile.findUnique({ where: { authUserId: data.user.id } });
  if (!profile || profile.role !== "ADMIN") return null;
  return { authUserId: data.user.id, profileId: profile.id, fullName: profile.fullName, email: data.user.email ?? "" };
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
