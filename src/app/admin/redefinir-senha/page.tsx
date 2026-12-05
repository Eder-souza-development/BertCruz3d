// Página aberta pelo link do e-mail de recuperação: permite definir uma nova senha (exige o cookie bc_recovery do fluxo PKCE).
import { cookies } from "next/headers";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetForm } from "@/components/auth/reset-form";

export const metadata = { title: "Redefinir senha - BertCruz3D" };

export default async function ResetPage() {
  const valid = (await cookies()).get("bc_recovery")?.value === "1";
  if (!valid) {
    return (
      <AuthCard title="Link inválido ou expirado">
        <p className="text-sm text-slate-600">Solicite um novo link de recuperação.</p>
        <Link href="/admin/recuperar-senha" className="mt-4 inline-block text-blue-600 hover:underline">Recuperar senha</Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Redefinir senha" subtitle="Escolha uma nova senha com ao menos 8 caracteres.">
      <ResetForm />
    </AuthCard>
  );
}
