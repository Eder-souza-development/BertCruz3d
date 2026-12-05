// GET e PATCH da configuração de preço de referência.
import { adminRoute, readJson } from "@/lib/api";
import { settingsPatchSchema } from "@/modules/pricing/schemas";
import { getPricingSettings, restoreDefaultPricing, updatePricingSettings } from "@/modules/settings/pricing-settings";

export const GET = adminRoute(async () => Response.json(await getPricingSettings()));

export const PATCH = adminRoute(async (req, admin) => {
  const body = settingsPatchSchema.parse(await readJson(req));
  const result = "restoreDefault" in body ? await restoreDefaultPricing(admin.profileId) : await updatePricingSettings(body.referencePrice, admin.profileId);
  return Response.json(result);
});
