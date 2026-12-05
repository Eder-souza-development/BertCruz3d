import { ErrorState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";
import { PricingSettingsForm } from "@/components/pricing/pricing-settings-form";
import { ApiError } from "@/lib/api";
import { getPricingSettings, type PricingSettingsDTO } from "@/modules/settings/pricing-settings";

export const metadata = { title: "Configurações - BertCruz3D" };

export default async function SettingsPage() {
  let settings: PricingSettingsDTO | null = null;
  let error = "";
  try { settings = await getPricingSettings(); } catch (e) { error = e instanceof ApiError ? e.message : "Não foi possível carregar as configurações."; }
  return (
    <div className="space-y-6">
      <PageHeader title="Configurações" />
      {settings ? <PricingSettingsForm initial={settings} /> : <ErrorState description={error} />}
      <section className="rounded-xl border border-dashed bg-white p-5 text-sm text-muted-foreground">
        <h2 className="text-lg font-semibold text-foreground">Backup e recuperação</h2>
        <p className="mt-1">Disponível na Etapa 8.</p>
      </section>
    </div>
  );
}
