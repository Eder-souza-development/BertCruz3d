// Lê o arquivo de um upload multipart (campo 'file' e 'id' opcional) e valida o corpo antes de processar.
import "server-only";
import { z } from "zod";
import { fail } from "@/lib/api";
import { MAX_IMAGE_BYTES } from "./rules";

/** Le o multipart com limite de tamanho ANTES de carregar o corpo na memoria. */
export async function readImageForm(req: Request): Promise<{ buffer: Buffer; type: string; name: string; id?: string }> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > MAX_IMAGE_BYTES + 1_000_000) return fail(413, "O arquivo excede 5 MB.", "TOO_LARGE");
  let form: FormData;
  try { form = await req.formData(); } catch { return fail(400, "Envie o arquivo como multipart/form-data.", "BAD_FORM"); }
  const file = form.get("file");
  if (!(file instanceof File)) return fail(400, "Arquivo não informado.", "NO_FILE");
  if (file.size > MAX_IMAGE_BYTES) return fail(413, "O arquivo excede 5 MB.", "TOO_LARGE");
  const rawId = form.get("id");
  const id = typeof rawId === "string" && rawId ? rawId : undefined;
  if (id && !z.string().uuid().safeParse(id).success) return fail(400, "Identificador inválido.", "VALIDATION");
  return { buffer: Buffer.from(await file.arrayBuffer()), type: file.type, name: file.name, id };
}

export const uuidParam = async (p: Promise<Record<string, string>>, key: string) => {
  const v = (await p)[key];
  return z.string().uuid().safeParse(v).success ? v : fail(404, "Imagem não encontrada.", "NOT_FOUND");
};
