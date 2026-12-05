// Base das APIs: 'adminRoute' envolve cada Route Handler aplicando, nesta ordem, janela de manutenção (backup/restauração),
// check de Origin (CSRF) em escritas, autenticação do administrador, validação Zod e respostas de erro seguras (sem vazar detalhes).
import "server-only";
import { ZodError } from "zod";
import { requireAdminApi, type AdminContext } from "@/modules/auth/session";
import { getMaintenance } from "@/modules/backup/control";

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string, public extra?: Record<string, unknown>) { super(message); }
}

export const fail = (status: number, message: string, code?: string, extra?: Record<string, unknown>) => { throw new ApiError(status, message, code, extra); };

function allowedOrigins(): string[] {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return [base, base.replace("localhost", "127.0.0.1")];
}

type Ctx = { params: Promise<Record<string, string>> };
type Handler = (req: Request, admin: AdminContext, ctx: Ctx) => Promise<Response>;

/** Envolve um Route Handler administrativo: origem (CSRF), autenticacao+autorizacao, validacao e erros seguros. */
export function adminRoute(handler: Handler) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
        const origin = req.headers.get("origin");
        if (origin && !allowedOrigins().includes(origin)) return Response.json({ error: "Origem não permitida." }, { status: 403 });
      }
      // Janela de manutencao (backup/restauracao): bloqueia gravacoes para garantir backup consistente.
      const maint = getMaintenance();
      if (maint) {
        const isBackupApi = new URL(req.url).pathname.startsWith("/api/backup");
        const write = !["GET", "HEAD", "OPTIONS"].includes(req.method);
        if (maint.mode === "restore" || (write && !isBackupApi)) return Response.json({ error: maint.mode === "restore" ? "Sistema em manutenção (restauração em andamento)." : "Backup em andamento: alterações temporariamente bloqueadas. Tente novamente em instantes.", code: "MAINTENANCE" }, { status: 503, headers: { "Retry-After": "30" } });
      }
      const auth = await requireAdminApi();
      if ("response" in auth) return auth.response;
      return await handler(req, auth.admin, ctx);
    } catch (e) {
      if (e instanceof ApiError) return Response.json({ error: e.message, code: e.code, ...e.extra }, { status: e.status });
      if (e instanceof ZodError) {
        const fieldErrors: Record<string, string> = {};
        for (const i of e.issues) fieldErrors[i.path.join(".") || "_"] ??= i.message;
        return Response.json({ error: "Dados inválidos.", code: "VALIDATION", fieldErrors }, { status: 400 });
      }
      console.error("[api] erro inesperado:", e instanceof Error ? e.message : "desconhecido");
      return Response.json({ error: "Erro interno. Tente novamente." }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try { return await req.json(); } catch { return fail(400, "Corpo da requisição inválido.", "BAD_JSON"); }
}
