// Regras das imagens da venda: enviar, substituir, remover e escolher a principal (no máximo 5, exatamente 1 principal).
// Banco e Storage não compartilham transação: envia o arquivo primeiro e, se o banco falhar, apaga o arquivo enviado.
import "server-only";
import { randomUUID } from "node:crypto";
import { fail } from "@/lib/api";
import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/generated/prisma/client";
import { putObject, removeObjects, signPaths } from "@/lib/storage";
import { ImageError, processImage, type ProcessedImage } from "./process";
import { MAX_IMAGES } from "./rules";

export type ImageDTO = {
  id: string; orderId: string; originalFilename: string; mimeType: string; sizeBytes: number; width: number; height: number;
  isPrimary: boolean; createdAt: string; url: string;
};
type Row = Prisma.OrderImageGetPayload<object>;

// Converte linhas do banco no formato enviado ao navegador, incluindo a URL assinada temporária (5 min) de cada imagem.
async function toDTOs(rows: Row[]): Promise<ImageDTO[]> {
  const urls = await signPaths(rows.map((r) => r.storagePath));
  return rows.map((r) => ({
    id: r.id, orderId: r.orderId, originalFilename: r.originalFilename, mimeType: r.mimeType, sizeBytes: r.sizeBytes, width: r.width, height: r.height,
    isPrimary: r.isPrimary, createdAt: r.createdAt.toISOString(), url: urls.get(r.storagePath) ?? "",
  }));
}

// Busca curta de uma venda só com os campos pedidos.
const order = <T extends Prisma.OrderFindUniqueArgs["select"]>(id: string, select: T) => prisma.order.findUnique({ where: { id }, select });

// Garante que a venda existe e NÃO está cancelada (imagens de venda cancelada ficam congeladas).
async function assertEditable(orderId: string) {
  const o = await order(orderId, { status: true });
  if (!o) return fail(404, "Venda não encontrada.", "NOT_FOUND");
  if (o.status === "CANCELLED") return fail(409, "Imagens de vendas canceladas não podem ser alteradas. Restaure a venda para editá-las.", "ORDER_CANCELLED");
}

/** Traduz erros das regras do banco (triggers) para respostas da API. */
function mapDbError(e: unknown): never {
  const msg = e instanceof Error ? e.message : "";
  if (msg.includes("Limite de 5 imagens")) fail(409, "Limite de 5 imagens por venda atingido.", "IMAGE_LIMIT");
  if (msg.includes("venda cancelada")) fail(409, "Imagens de vendas canceladas não podem ser alteradas.", "ORDER_CANCELLED");
  throw e;
}

// Trava a linha da venda até o fim da transação: operações concorrentes sobre as imagens da mesma venda ficam em fila.
const lockOrder = (tx: Prisma.TransactionClient, id: string) => tx.$queryRaw`select id from app.orders where id = ${id}::uuid for update`;

// Executa uma transação traduzindo erros das regras do banco em respostas da API.
async function inTx<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try { return await prisma.$transaction(fn); } catch (e) { return mapDbError(e); }
}

// Valida/recodifica a imagem; erros de validação viram resposta 400 com mensagem amigável.
async function process_(buf: Buffer, type: string, name: string): Promise<ProcessedImage> {
  try { return await processImage(buf, type, name); } catch (e) { if (e instanceof ImageError) return fail(400, e.message, "INVALID_IMAGE"); throw e; }
}

/** Lista as imagens da venda: a principal primeiro, depois por ordem de envio. */
export async function listImages(orderId: string): Promise<ImageDTO[]> {
  if (!(await order(orderId, { id: true }))) return fail(404, "Venda não encontrada.", "NOT_FOUND");
  const rows = await prisma.orderImage.findMany({ where: { orderId }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }, { id: "asc" }] });
  return toDTOs(rows);
}

type FileInput = { buffer: Buffer; type: string; name: string };

/**
 * Valida, processa, envia ao Storage e so entao grava os metadados. Se o banco recusar, o objeto enviado e removido.
 * Idempotente quando o cliente informa `imageId` (reenvio nao duplica).
 */
export async function addImage(orderId: string, adminId: string, file: FileInput, imageId?: string): Promise<{ image: ImageDTO; created: boolean }> {
  await assertEditable(orderId);
  if (imageId) {
    const ex = await prisma.orderImage.findUnique({ where: { id: imageId } });
    if (ex) return ex.orderId === orderId ? { image: (await toDTOs([ex]))[0], created: false } : fail(409, "Identificador já utilizado.", "ID_CONFLICT");
  }
  if ((await prisma.orderImage.count({ where: { orderId } })) >= MAX_IMAGES) return fail(409, "Limite de 5 imagens por venda atingido.", "IMAGE_LIMIT");

  const img = await process_(file.buffer, file.type, file.name);
  const id = imageId ?? randomUUID();
  const path = `orders/${orderId}/${id}.${img.extension}`;
  try { await putObject(path, img.buffer, img.mimeType, !!imageId); }
  catch (e) { console.error("[images] upload falhou"); throw e; }

  try {
    const row = await inTx(async (tx) => {
      await lockOrder(tx, orderId); // serializa uploads concorrentes da mesma venda
      const o = await tx.order.findUnique({ where: { id: orderId }, select: { status: true } });
      if (!o) return fail(404, "Venda não encontrada.", "NOT_FOUND");
      if (o.status === "CANCELLED") return fail(409, "Imagens de vendas canceladas não podem ser alteradas.", "ORDER_CANCELLED");
      const count = await tx.orderImage.count({ where: { orderId } });
      if (count >= MAX_IMAGES) return fail(409, "Limite de 5 imagens por venda atingido.", "IMAGE_LIMIT");
      return tx.orderImage.create({ data: { id, orderId, storagePath: path, originalFilename: img.originalFilename, mimeType: img.mimeType, sizeBytes: img.sizeBytes, width: img.width, height: img.height, isPrimary: count === 0, createdBy: adminId } });
    });
    return { image: (await toDTOs([row]))[0], created: true };
  } catch (e) {
    if (imageId && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") { // corrida do mesmo id: o outro envio venceu; o objeto e o mesmo
      const ex = await prisma.orderImage.findUnique({ where: { id } });
      if (ex && ex.orderId === orderId) return { image: (await toDTOs([ex]))[0], created: false };
    }
    await removeObjects([path]); // compensacao: nada de arquivo orfao
    throw e;
  }
}

/** Define a imagem principal: a anterior deixa de ser principal na mesma transação (sempre exatamente uma). */
export async function setPrimary(orderId: string, imageId: string): Promise<ImageDTO[]> {
  await assertEditable(orderId);
  await inTx(async (tx) => {
    await lockOrder(tx, orderId);
    const img = await tx.orderImage.findFirst({ where: { id: imageId, orderId } });
    if (!img) return fail(404, "Imagem não encontrada.", "NOT_FOUND");
    await tx.orderImage.updateMany({ where: { orderId, isPrimary: true, id: { not: imageId } }, data: { isPrimary: false } });
    await tx.orderImage.update({ where: { id: imageId }, data: { isPrimary: true } });
  });
  return listImages(orderId);
}

/** Remove a imagem (banco primeiro, depois o arquivo). Se era a principal, a mais antiga restante assume. */
export async function deleteImage(orderId: string, imageId: string): Promise<void> {
  await assertEditable(orderId);
  const path = await inTx(async (tx) => {
    await lockOrder(tx, orderId);
    const img = await tx.orderImage.findFirst({ where: { id: imageId, orderId } });
    if (!img) return fail(404, "Imagem não encontrada.", "NOT_FOUND");
    await tx.orderImage.delete({ where: { id: imageId } });
    if (img.isPrimary) { // garante exatamente uma principal enquanto houver imagens
      const next = await tx.orderImage.findFirst({ where: { orderId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
      if (next) await tx.orderImage.update({ where: { id: next.id }, data: { isPrimary: true } });
    }
    return img.storagePath;
  });
  await removeObjects([path]); // apos o commit; falha aqui deixa apenas um objeto sem referencia (registrado em log)
}

/**
 * Substitui uma imagem: a nova e validada e enviada ANTES; so depois o registro antigo e trocado (mesma transacao)
 * e o arquivo antigo removido. Se algo falhar, a imagem anterior permanece intacta.
 */
export async function replaceImage(orderId: string, imageId: string, adminId: string, file: FileInput): Promise<ImageDTO> {
  await assertEditable(orderId);
  if (!(await prisma.orderImage.findFirst({ where: { id: imageId, orderId } }))) return fail(404, "Imagem não encontrada.", "NOT_FOUND");
  const img = await process_(file.buffer, file.type, file.name);
  const newId = randomUUID();
  const path = `orders/${orderId}/${newId}.${img.extension}`;
  await putObject(path, img.buffer, img.mimeType, false);

  try {
    const { row, oldPath } = await inTx(async (tx) => {
      await lockOrder(tx, orderId);
      const o = await tx.order.findUnique({ where: { id: orderId }, select: { status: true } });
      if (o?.status === "CANCELLED") return fail(409, "Imagens de vendas canceladas não podem ser alteradas.", "ORDER_CANCELLED");
      const old = await tx.orderImage.findFirst({ where: { id: imageId, orderId } });
      if (!old) return fail(409, "A imagem foi removida por outra operação.", "IMAGE_GONE");
      await tx.orderImage.delete({ where: { id: imageId } });
      const created = await tx.orderImage.create({ data: { id: newId, orderId, storagePath: path, originalFilename: img.originalFilename, mimeType: img.mimeType, sizeBytes: img.sizeBytes, width: img.width, height: img.height, isPrimary: old.isPrimary, createdBy: adminId } });
      return { row: created, oldPath: old.storagePath };
    });
    await removeObjects([oldPath]);
    return (await toDTOs([row]))[0];
  } catch (e) {
    await removeObjects([path]); // a anterior segue intacta
    throw e;
  }
}
