// Tipos e função de envio da fila de imagens. Cada arquivo tem um id estável, então reenviar não duplica a imagem.
import { apiFetch } from "@/lib/client-api";
import type { ImageDTO } from "@/modules/orders/images/service";
import type { UploadStatus } from "./image-upload-progress";

export type QueueItem = { key: string; file: File; previewUrl: string; status: UploadStatus; error?: string; wantsPrimary: boolean };

/** Envia um arquivo com id estavel (reenvio idempotente). */
export async function uploadOne(orderId: string, item: QueueItem): Promise<{ ok: true; image: ImageDTO } | { ok: false; error: string }> {
  const fd = new FormData();
  fd.append("file", item.file);
  fd.append("id", item.key);
  const r = await apiFetch<ImageDTO>(`/api/orders/${orderId}/images`, { method: "POST", body: fd });
  return r.ok ? { ok: true, image: r.data } : { ok: false, error: r.error };
}
