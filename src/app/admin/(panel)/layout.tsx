// Layout do painel logado: exige administrador, mostra menu lateral e cabeçalho, avisa quando há backup em andamento
// e bloqueia a tela durante uma restauração (modo de manutenção).
import type { ReactNode } from "react";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { requireAdmin } from "@/modules/auth/session";
import { getMaintenance } from "@/modules/backup/control";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } }; // área privada: nunca aparece no Google

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  const maint = getMaintenance();
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header fullName={admin.fullName} email={admin.email} />
        <main className="flex-1 p-4 md:p-8">
          {maint?.mode === "restore" ? (
            <div role="alert" className="mx-auto max-w-xl rounded-xl border border-amber-300 bg-amber-50 p-6 text-center" data-testid="maintenance">
              <h1 className="text-xl font-bold text-amber-900">Sistema em manutenção</h1>
              <p className="mt-2 text-sm text-amber-900">Uma restauração de backup está em andamento ou não foi concluída. O sistema será liberado somente após a validação dos dados.</p>
            </div>
          ) : (
            <>
              {maint?.mode === "backup" && <p role="status" className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900" data-testid="maintenance-banner">Backup em andamento: alterações estão temporariamente bloqueadas (poucos segundos).</p>}
              {children}
            </>
          )}
        </main>
      </div>
      <Toaster richColors position="top-right" />
    </div>
  );
}
