// Barra/estado de progresso do envio de uma imagem.
import { AlertCircle, CheckCircle2, Clock, Loader2 } from "lucide-react";

export type UploadStatus = "queued" | "uploading" | "done" | "error";

// Sem percentuais inventados: apenas o estado real de cada arquivo.
export function ImageUploadProgress({ status, error }: { status: UploadStatus; error?: string }) {
  const map = {
    queued: { Icon: Clock, text: "Aguardando envio", cls: "text-slate-600" },
    uploading: { Icon: Loader2, text: "Enviando...", cls: "text-blue-700" },
    done: { Icon: CheckCircle2, text: "Enviada", cls: "text-green-700" },
    error: { Icon: AlertCircle, text: error ?? "Falha no envio", cls: "text-red-700" },
  }[status];
  return (
    <p className={`flex items-start gap-1 text-xs ${map.cls}`} role={status === "error" ? "alert" : "status"}>
      <map.Icon size={14} aria-hidden className={`mt-px shrink-0 ${status === "uploading" ? "animate-spin" : ""}`} /> <span>{map.text}</span>
    </p>
  );
}
