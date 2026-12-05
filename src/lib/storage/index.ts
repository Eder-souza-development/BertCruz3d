// Acesso ao Supabase Storage (bucket privado 'order-images') usando a chave de serviço, SOMENTE no servidor. O navegador só recebe URLs assinadas temporárias.
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Acesso ao Storage com a chave privilegiada, SOMENTE no servidor. O navegador so recebe URLs assinadas temporarias.
export const IMAGES_BUCKET = "order-images";
export const SIGNED_URL_TTL_SECONDS = 300;

const internalUrl = () => process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publicUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;

let client: SupabaseClient | null = null;
function storage() {
  client ??= createClient(internalUrl(), process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  return client.storage.from(IMAGES_BUCKET);
}

/** A URL assinada nasce com o endereco interno (container); o navegador precisa do endereco publico local. */
const toBrowserUrl = (signed: string) => (signed.startsWith(internalUrl()) ? publicUrl() + signed.slice(internalUrl().length) : signed);

export async function putObject(path: string, data: Buffer, contentType: string, upsert = false): Promise<void> {
  const { error } = await storage().upload(path, data, { contentType, upsert, cacheControl: "private, max-age=0" });
  if (error) throw new Error(`storage upload falhou: ${error.message}`);
}

/** Melhor esforco: retorna os caminhos que NAO puderam ser removidos (candidatos a orfaos). */
export async function removeObjects(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const { error } = await storage().remove(paths);
  if (error) { console.error("[storage] falha ao remover objetos (possiveis orfaos):", paths.length); return paths; }
  return [];
}

export async function signPaths(paths: string[], expiresIn = SIGNED_URL_TTL_SECONDS): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!paths.length) return out;
  const { data, error } = await storage().createSignedUrls(paths, expiresIn);
  if (error || !data) throw new Error("storage: falha ao assinar URLs");
  for (const d of data) if (d.path && d.signedUrl) out.set(d.path, toBrowserUrl(d.signedUrl));
  return out;
}
