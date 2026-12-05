// GET /api/me: devolve quem é o administrador logado (ou 401).
import { requireAdminApi } from "@/modules/auth/session";

export async function GET() {
  const r = await requireAdminApi();
  if ("response" in r) return r.response;
  return Response.json({ id: r.admin.profileId, fullName: r.admin.fullName, email: r.admin.email });
}
