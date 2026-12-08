// GET e PATCH das configurações de SEO e Marketing (só administrador). Ao salvar, a Home é regenerada na hora.
import { revalidatePath } from "next/cache";
import { adminRoute, readJson } from "@/lib/api";
import { siteSettingsSchema } from "@/modules/site/schemas";
import { getSiteSettings, saveSiteSettings } from "@/modules/site/service";

export const GET = adminRoute(async () => Response.json(await getSiteSettings()));

export const PATCH = adminRoute(async (req) => {
  const body = siteSettingsSchema.parse(await readJson(req));
  const saved = await saveSiteSettings(body);
  revalidatePath("/");
  return Response.json(saved);
});
