import { adminRoute, readJson } from "@/lib/api";
import { getOverview, requestManualBackup, saveConfig } from "@/modules/backup/control";

export const dynamic = "force-dynamic";
export const GET = adminRoute(async () => Response.json(getOverview()));
// Solicita backup manual: responde de imediato (202); o worker executa de forma assincrona.
export const POST = adminRoute(async () => Response.json(requestManualBackup(), { status: 202 }));
export const PUT = adminRoute(async (req) => { saveConfig(await readJson(req)); return Response.json(getOverview()); });
