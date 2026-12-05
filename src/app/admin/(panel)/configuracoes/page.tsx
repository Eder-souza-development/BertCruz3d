// Configurações: preço de referência da calculadora e a seção de Backup e recuperação.
import { ErrorState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";
import { BackupSection } from "@/components/backup/backup-section";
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
      <BackupSection />
    </div>
  );
}
