// Lê e valida o :id (UUID) das rotas de vendas; id inválido vira 404.
import "server-only";
import { z } from "zod";
import { fail } from "@/lib/api";

export async function orderIdOf(ctx: { params: Promise<Record<string, string>> }): Promise<string> {
  const id = (await ctx.params).id;
  return z.string().uuid().safeParse(id).success ? id : fail(404, "Venda não encontrada.", "NOT_FOUND");
}
