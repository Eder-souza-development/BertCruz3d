// Regras compartilhadas (cliente e servidor).
export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5_000_000;
export const MAX_DIMENSION = 12_000; // px por lado
export const MAX_PIXELS = 50_000_000;
export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"] as const;
export const ALLOWED_EXT = ["jpg", "jpeg", "png", "webp"] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];

export const EXT_FOR_MIME: Record<AllowedMime, "jpg" | "png" | "webp"> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const extOf = (name: string) => name.toLowerCase().split(".").pop() ?? "";

/** Validacao rapida (UX no navegador). A validacao definitiva e sempre feita no servidor. */
export function validateImageMeta(file: { name: string; size: number; type: string }): string | null {
  if (!(ALLOWED_EXT as readonly string[]).includes(extOf(file.name))) return "Formato não permitido. Use JPG, JPEG, PNG ou WEBP.";
  if (!(ALLOWED_MIME as readonly string[]).includes(file.type)) return "Tipo de arquivo não permitido. Use JPG, PNG ou WEBP.";
  if (file.size <= 0) return "O arquivo está vazio.";
  if (file.size > MAX_IMAGE_BYTES) return "O arquivo excede 5 MB.";
  return null;
}
