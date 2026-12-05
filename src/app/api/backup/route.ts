// API de backup: GET estado geral; POST pede um backup manual (responde 202 e o worker executa); PUT salva a configuração.
import { adminRoute, readJson } from "@/lib/api";
import { getOverview, requestManualBackup, saveConfig } from "@/modules/backup/control";

export const dynamic = "force-dynamic";
export const GET = adminRoute(async () => Response.json(getOverview()));
// Solicita backup manual: responde de imediato (202); o worker executa de forma assincrona.
export const POST = adminRoute(async () => Response.json(requestManualBackup(), { status: 202 }));
export const PUT = adminRoute(async (req) => { saveConfig(await readJson(req)); return Response.json(getOverview()); });
