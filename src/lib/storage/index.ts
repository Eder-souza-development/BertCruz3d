// Armazenamento das imagens das vendas em DISCO (pasta privada, volume do servidor). SOMENTE servidor.
// O navegador nunca recebe o caminho do disco: recebe uma URL temporária assinada (HMAC) que aponta para
// /api/files/<caminho>?exp=...&sig=..., servida por src/app/api/files/[...path]/route.ts.
import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const SIGNED_URL_TTL_SECONDS = 300;
/** Mesma regra usada pelo backup-worker: segmentos simples, sem ".." e sem barras iniciais. */
export const SAFE_OBJECT_PATH = /^(?!.*\.\.)[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
export const CONTENT_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

const baseDir = () => path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || "./storage-data");
function secret() {
  const s = process.env.STORAGE_SIGNING_SECRET;
  if (!s || s.length < 32) throw new Error("STORAGE_SIGNING_SECRET ausente ou curto demais (mínimo 32 caracteres).");
  return s;
}

/** Caminho absoluto dentro da pasta de imagens; recusa qualquer caminho que escape dela. */
export function resolveObject(objectPath: string): string {
  if (!SAFE_OBJECT_PATH.test(objectPath)) throw new Error("caminho de arquivo inválido");
  const root = baseDir();
  const full = path.resolve(/*turbopackIgnore: true*/ root, objectPath);
  if (!full.startsWith(root + path.sep)) throw new Error("caminho de arquivo inválido");
  return full;
}

const signature = (objectPath: string, exp: number) => crypto.createHmac("sha256", secret()).update(`${objectPath}\n${exp}`).digest("hex");

/** Confere assinatura e validade de uma URL (comparação em tempo constante). */
export function verifySignature(objectPath: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  const a = Buffer.from(signature(objectPath, exp));
  const b = Buffer.from(sig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Grava o arquivo de forma atômica (temporário + rename). Com upsert=false, recusa sobrescrever. */
export async function putObject(objectPath: string, data: Buffer, _contentType: string, upsert = false): Promise<void> {
  const full = resolveObject(objectPath);
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(full), { recursive: true, mode: 0o700 });
  if (!upsert) {
    const exists = await fs.stat(/*turbopackIgnore: true*/ full).then(() => true, () => false);
    if (exists) throw new Error("storage upload falhou: arquivo já existe");
  }
  const tmp = `${full}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  try {
    await fs.writeFile(/*turbopackIgnore: true*/ tmp, data, { mode: 0o600 });
    await fs.rename(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ full);
  } catch (e) {
    await fs.rm(/*turbopackIgnore: true*/ tmp, { force: true });
    throw new Error(`storage upload falhou: ${(e as Error).message}`);
  }
}

/** Lê o arquivo (null se não existir). */
export async function getObject(objectPath: string): Promise<Buffer | null> {
  try { return await fs.readFile(/*turbopackIgnore: true*/ resolveObject(objectPath)); } catch { return null; }
}

/** Melhor esforco: retorna os caminhos que NAO puderam ser removidos (candidatos a orfaos). */
export async function removeObjects(paths: string[]): Promise<string[]> {
  const failed: string[] = [];
  for (const p of paths) {
    try { await fs.rm(/*turbopackIgnore: true*/ resolveObject(p), { force: true }); } catch { failed.push(p); }
  }
  if (failed.length) console.error("[storage] falha ao remover arquivos (possiveis orfaos):", failed.length);
  return failed;
}

/** Gera URLs temporárias (relativas ao site) para os caminhos informados. */
export async function signPaths(paths: string[], expiresIn = SIGNED_URL_TTL_SECONDS): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const exp = Math.floor(Date.now() / 1000) + expiresIn;
  for (const p of paths) {
    if (!SAFE_OBJECT_PATH.test(p)) continue;
    out.set(p, `/api/files/${p.split("/").map(encodeURIComponent).join("/")}?exp=${exp}&sig=${signature(p, exp)}`);
  }
  return out;
}
