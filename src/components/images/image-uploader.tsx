// Seleção de imagens no formulário de nova venda: valida na hora, mostra a fila e garante exatamente uma principal.
"use client";
import { toast } from "sonner";
import { ImageDropzone } from "./image-dropzone";
import { ImagePreview } from "./image-preview";
import type { QueueItem } from "./upload-queue";
import { MAX_IMAGES, validateImageMeta } from "@/modules/orders/images/rules";

/** Fila de imagens do formulario de cadastro (arquivos locais, enviados apos a venda ser criada). */
export function ImageUploader({ items, onChange, locked, onRetry }: { items: QueueItem[]; onChange: (items: QueueItem[]) => void; locked?: boolean; onRetry?: (key: string) => void }) {
  const add = (files: File[]) => {
    const room = MAX_IMAGES - items.length;
    const accepted: QueueItem[] = [];
    for (const f of files) {
      const err = validateImageMeta(f);
      if (err) { toast.error(`${f.name}: ${err}`); continue; }
      if (accepted.length >= room) { toast.error(`Limite de ${MAX_IMAGES} imagens por venda. ${f.name} não foi adicionada.`); continue; }
      accepted.push({ key: crypto.randomUUID(), file: f, previewUrl: URL.createObjectURL(f), status: "queued", wantsPrimary: false });
    }
    if (!accepted.length) return;
    const next = [...items, ...accepted];
    if (!next.some((i) => i.wantsPrimary)) next[0] = { ...next[0], wantsPrimary: true }; // a primeira vira principal
    onChange(next);
  };
  const remove = (key: string) => {
    const gone = items.find((i) => i.key === key);
    if (gone) URL.revokeObjectURL(gone.previewUrl);
    const next = items.filter((i) => i.key !== key);
    if (next.length && !next.some((i) => i.wantsPrimary)) next[0] = { ...next[0], wantsPrimary: true }; // sempre exatamente uma principal
    onChange(next);
  };
  const setPrimary = (key: string) => onChange(items.map((i) => ({ ...i, wantsPrimary: i.key === key })));

  return (
    <section aria-labelledby="images-title" className="space-y-3 border-t pt-4">
      <div className="flex items-center justify-between">
        <h2 id="images-title" className="text-sm font-semibold">Imagens <span className="font-normal text-muted-foreground">(opcional)</span></h2>
        <span className="text-sm text-muted-foreground" data-testid="image-counter">{items.length} de {MAX_IMAGES}</span>
      </div>
      {!locked && <ImageDropzone onFiles={add} remaining={MAX_IMAGES - items.length} />}
      {items.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {items.map((it) => <ImagePreview key={it.key} item={it} locked={locked} onRemove={() => remove(it.key)} onPrimary={() => setPrimary(it.key)} onRetry={onRetry ? () => onRetry(it.key) : undefined} />)}
        </ul>
      )}
    </section>
  );
}
