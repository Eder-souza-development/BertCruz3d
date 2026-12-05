// GET /api/files/<caminho>?exp=<unix>&sig=<hmac>: entrega uma imagem de venda a quem tem uma URL assinada e ainda válida (5 min).
// Não exige cookie: a assinatura HMAC (segredo só do servidor) é a autorização, como era com as URLs assinadas do Storage.
// Qualquer falha (assinatura, validade, caminho, arquivo ausente) responde 404 genérico, sem detalhes.
import { CONTENT_TYPES, SAFE_OBJECT_PATH, getObject, verifySignature } from "@/lib/storage";

const notFound = () => new Response("Não encontrado.", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const objectPath = path.join("/");
  const url = new URL(req.url);
  const exp = Number(url.searchParams.get("exp"));
  const sig = url.searchParams.get("sig") ?? "";
  if (!SAFE_OBJECT_PATH.test(objectPath) || !verifySignature(objectPath, exp, sig)) return notFound();

  const type = CONTENT_TYPES[objectPath.split(".").pop()?.toLowerCase() ?? ""];
  const data = type ? await getObject(objectPath) : null;
  if (!data || !type) return notFound();
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": type,
      "Content-Length": String(data.length),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
