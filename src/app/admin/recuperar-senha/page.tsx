// Página para pedir o e-mail de recuperação de senha.
import { AuthCard } from "@/components/auth/auth-card";
import { RecoveryForm } from "@/components/auth/recovery-form";

export const metadata = { title: "Recuperar senha - BertCruz3D" };

export default async function RecoverPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const sp = await searchParams;
  return (
    <AuthCard title="Recuperar senha" subtitle="Informe seu e-mail para receber o link de redefinição.">
      <RecoveryForm linkError={sp.erro === "link"} />
    </AuthCard>
  );
}
