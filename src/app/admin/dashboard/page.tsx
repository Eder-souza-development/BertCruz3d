import { logoutAction } from "@/modules/auth/actions";
import { requireAdmin } from "@/modules/auth/session";

export const metadata = { title: "Dashboard - BertCruz3D" };

// Provisorio (Etapa 3). O dashboard real e o layout administrativo vem nas Etapas 4 e 7.
export default async function DashboardPage() {
  const admin = await requireAdmin();
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
      <p className="mt-2 text-slate-600">Olá, {admin.fullName}.</p>
      <form action={logoutAction} className="mt-6">
        <button className="rounded-lg border border-slate-300 px-4 py-2 hover:bg-slate-100">Sair</button>
      </form>
    </main>
  );
}
