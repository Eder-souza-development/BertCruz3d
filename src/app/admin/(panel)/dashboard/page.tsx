import { EmptyState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";
import { requireAdmin } from "@/modules/auth/session";

export const metadata = { title: "Dashboard - BertCruz3D" };

export default async function DashboardPage() {
  const admin = await requireAdmin();
  return (
    <>
      <PageHeader title="Dashboard" description={`Olá, ${admin.fullName}.`} />
      <EmptyState title="Indicadores em construção" description="O dashboard completo será implementado na Etapa 7." />
    </>
  );
}
