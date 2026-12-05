// GET /api/backup/runs/:id: progresso de uma execução de backup.
import { adminRoute, fail } from "@/lib/api";
import { getRun } from "@/modules/backup/control";

export const dynamic = "force-dynamic";
export const GET = adminRoute(async (_req, _admin, ctx) => {
  const { id } = await ctx.params;
  return Response.json(getRun(id) ?? fail(404, "Execução não encontrada.", "NOT_FOUND"));
});
