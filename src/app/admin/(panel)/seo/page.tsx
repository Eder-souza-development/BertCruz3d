// SEO e Marketing: configurações do site público (títulos, contatos, localização e códigos do Google).
import { ErrorState } from "@/components/common/states";
import { PageHeader } from "@/components/common/page-header";
import { SiteSettingsForm } from "@/components/site/site-settings-form";
import { ApiError } from "@/lib/api";
import { isProductionUrl, siteUrl } from "@/lib/seo";
import { getSiteSettings, type SiteSettingsDTO } from "@/modules/site/service";

export const metadata = { title: "SEO e Marketing - BertCruz3D" };

export default async function SeoPage() {
  let settings: SiteSettingsDTO | null = null;
  let error = "";
  try { settings = await getSiteSettings(); } catch (e) { error = e instanceof ApiError ? e.message : "Não foi possível carregar as configurações."; }
  const url = siteUrl();
  return (
    <div className="space-y-6">
      <PageHeader title="SEO e Marketing" />
      {settings ? <SiteSettingsForm initial={settings} siteUrl={url} indexable={isProductionUrl(url)} /> : <ErrorState description={error} />}
    </div>
  );
}
