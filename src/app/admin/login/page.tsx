// Página de login do administrador (formulário em components/auth/login-form).
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { getCurrentAdmin } from "@/modules/auth/session";

export const metadata = { title: "Entrar - BertCruz3D", robots: { index: false, follow: false } }; // login: fora do Google

export default async function LoginPage() {
  if (await getCurrentAdmin()) redirect("/admin/dashboard");
  return (
    <AuthCard title="Acesso administrativo" subtitle="Entre com seu e-mail e senha.">
      <LoginForm />
    </AuthCard>
  );
}
