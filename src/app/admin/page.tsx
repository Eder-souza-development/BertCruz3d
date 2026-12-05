// Entrada /admin: manda para o dashboard se houver administrador logado, ou para o login.
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/modules/auth/session";

export default async function AdminEntry() {
  redirect((await getCurrentAdmin()) ? "/admin/dashboard" : "/admin/login");
}
