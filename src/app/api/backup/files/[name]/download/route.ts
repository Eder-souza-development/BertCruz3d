// Download autenticado de um backup. O nome é validado por padrão rígido e só arquivos já validados pelo worker são entregues (sem caminhos livres).
import fs from "node:fs";
import { Readable } from "node:stream";
import { adminRoute, fail } from "@/lib/api";
import { resolveDownload } from "@/modules/backup/control";

export const dynamic = "force-dynamic";
// Download autenticado e validado no servidor: o nome precisa seguir o padrao e existir nas pastas autorizadas. Nunca aceita caminhos.
export const GET = adminRoute(async (_req, _admin, ctx) => {
  const { name } = await ctx.params;
  const f = resolveDownload(name) ?? fail(404, "Backup não encontrado ou ainda não validado.", "NOT_FOUND");
  return new Response(Readable.toWeb(fs.createReadStream(f.file)) as ReadableStream, {
    headers: { "Content-Type": "application/gzip", "Content-Length": String(f.size), "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
});
