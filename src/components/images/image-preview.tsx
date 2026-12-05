// Miniatura de uma imagem na fila de envio, com remover e escolher como principal.
"use client";
import { RotateCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImageUploadProgress } from "./image-upload-progress";
import { PrimaryImageSelector } from "./primary-image-selector";
import type { QueueItem } from "./upload-queue";

export function ImagePreview({ item, onRemove, onPrimary, onRetry, locked }: { item: QueueItem; onRemove: () => void; onPrimary: () => void; onRetry?: () => void; locked?: boolean }) {
  const kb = item.file.size / 1000;
  return (
    <li className="space-y-1.5 rounded-xl border bg-white p-2" data-testid="queue-item">
      <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element -- previa local (blob) */}
        <img src={item.previewUrl} alt={`Prévia de ${item.file.name}`} className="h-full w-full object-contain" />
        {!locked && <Button type="button" size="icon-sm" variant="secondary" className="absolute right-1 top-1" onClick={onRemove} aria-label={`Remover ${item.file.name}`}><X size={14} /></Button>}
      </div>
      <p className="truncate text-xs font-medium" title={item.file.name}>{item.file.name}</p>
      <p className="text-xs text-muted-foreground">{kb >= 1000 ? `${(kb / 1000).toFixed(1)} MB` : `${Math.round(kb)} KB`}</p>
      {item.status !== "queued" || locked ? <ImageUploadProgress status={item.status} error={item.error} /> : null}
      <div className="flex flex-wrap items-center gap-1">
        <PrimaryImageSelector isPrimary={item.wantsPrimary} onSelect={onPrimary} disabled={locked && item.status === "done"} label={item.file.name} />
        {item.status === "error" && onRetry && <Button type="button" size="sm" variant="outline" onClick={onRetry}><RotateCw size={12} aria-hidden /> Tentar de novo</Button>}
      </div>
    </li>
  );
}
