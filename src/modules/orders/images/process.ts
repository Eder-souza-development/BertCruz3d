// Pipeline de segurança da imagem: confere tamanho, extensão, MIME e assinatura, decodifica por inteiro (sharp) e RECODIFICA,
// removendo EXIF e qualquer conteúdo embutido. Só o resultado recodificado é guardado.
import "server-only";
import sharp from "sharp";
import { EXT_FOR_MIME, MAX_DIMENSION, MAX_IMAGE_BYTES, MAX_PIXELS, ALLOWED_EXT, ALLOWED_MIME, type AllowedMime } from "./rules";

// Erro de validação de imagem: a mensagem é segura para mostrar ao administrador.
export class ImageError extends Error {}

export type ProcessedImage = { buffer: Buffer; mimeType: AllowedMime; extension: "jpg" | "png" | "webp"; width: number; height: number; sizeBytes: number; originalFilename: string };

/** Detecta o tipo real pela assinatura binaria (nao confia em extensao nem Content-Type). */
export function detectMime(b: Buffer): AllowedMime | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length >= 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

/** Remove caminhos, caracteres de controle e limita o tamanho. Nunca usado como caminho no Storage. */
export function sanitizeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").trim().slice(0, 255);
  return clean || "imagem";
}

/**
 * Valida (tamanho, extensao, MIME declarado, assinatura, decodificacao completa, dimensoes, pixels) e
 * RE-CODIFICA a imagem: remove EXIF/GPS e qualquer conteudo anexado (polyglots), aplicando a orientacao.
 */
export async function processImage(input: Buffer, declaredType: string, filename: string): Promise<ProcessedImage> {
  if (input.length === 0) throw new ImageError("O arquivo está vazio.");
  if (input.length > MAX_IMAGE_BYTES) throw new ImageError("O arquivo excede 5 MB.");

  // Camada 2: extensão e tipo informado pelo navegador (úteis, mas facilmente falsificáveis).
  const ext = (filename.toLowerCase().split(".").pop() ?? "");
  if (!(ALLOWED_EXT as readonly string[]).includes(ext)) throw new ImageError("Formato não permitido. Use JPG, JPEG, PNG ou WEBP.");
  if (!(ALLOWED_MIME as readonly string[]).includes(declaredType)) throw new ImageError("Tipo de arquivo não permitido. Use JPG, PNG ou WEBP.");

  // Camada 3: assinatura binária do arquivo (o que ele REALMENTE é). Os três tipos precisam concordar.
  const real = detectMime(input);
  if (!real) throw new ImageError("O conteúdo do arquivo não é uma imagem JPG, PNG ou WEBP válida.");
  const extMime: AllowedMime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  if (real !== declaredType || real !== extMime) throw new ImageError("A extensão ou o tipo informado não correspondem ao conteúdo real do arquivo.");

  // Camada 4: o sharp lê a imagem. "failOn: error" rejeita arquivos corrompidos; limitInputPixels barra "bombas" de descompressão.
  try {
    const base = sharp(input, { failOn: "error", limitInputPixels: MAX_PIXELS });
    const meta = await base.metadata();
    if (!meta.width || !meta.height || meta.width <= 0 || meta.height <= 0) throw new ImageError("Não foi possível ler as dimensões da imagem.");
    if (meta.width > MAX_DIMENSION || meta.height > MAX_DIMENSION) throw new ImageError(`Dimensões acima do limite de ${MAX_DIMENSION} px por lado.`);
    if ((meta.pages ?? 1) > 1) throw new ImageError("Imagens animadas não são permitidas.");

    // Decodificacao completa (detecta arquivos corrompidos/truncados) + re-codificacao sem metadados.
    let pipeline = sharp(input, { failOn: "error", limitInputPixels: MAX_PIXELS }).rotate();
    pipeline = real === "image/jpeg" ? pipeline.jpeg({ quality: 90 }) : real === "image/png" ? pipeline.png({ compressionLevel: 9 }) : pipeline.webp({ quality: 90 });
    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });

    if (data.length > MAX_IMAGE_BYTES) throw new ImageError("A imagem excede 5 MB após o processamento.");
    if (info.width <= 0 || info.height <= 0) throw new ImageError("Dimensões inválidas.");
    return { buffer: data, mimeType: real, extension: EXT_FOR_MIME[real], width: info.width, height: info.height, sizeBytes: data.length, originalFilename: sanitizeFilename(filename) };
  } catch (e) {
    if (e instanceof ImageError) throw e;
    throw new ImageError("O arquivo está corrompido ou não pôde ser decodificado como imagem.");
  }
}
