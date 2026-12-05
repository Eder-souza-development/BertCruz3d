// GET /api/dashboard?period=...: números do dashboard (validação em modules/dashboard/schemas).
import { adminRoute } from "@/lib/api";
import { dashboardQuerySchema } from "@/modules/dashboard/schemas";
import { getDashboard } from "@/modules/dashboard/service";

export const GET = adminRoute(async (req) => Response.json(await getDashboard(dashboardQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams)))));
