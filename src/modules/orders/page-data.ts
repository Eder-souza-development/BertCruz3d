// Carrega uma venda para as páginas do painel (404 se o id for inválido ou não existir).
import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ApiError } from "@/lib/api";
import { requireAdmin } from "@/modules/auth/session";
import { getOrder } from "./service";

/** Carrega uma venda para paginas do painel (exige administrador; 404 para id invalido/inexistente). */
export async function loadOrderForPage(idParam: string) {
  await requireAdmin();
  if (!z.string().uuid().safeParse(idParam).success) notFound();
  try { return await getOrder(idParam); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
}
