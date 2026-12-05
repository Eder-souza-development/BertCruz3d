// Gerenciador de imagens de uma venda já salva: adicionar, substituir, remover, escolher principal e ampliar.
// Em vendas canceladas fica somente leitura.
"use client";
import { Replace, Trash2 } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/client-api";
import { MAX_IMAGES, validateImageMeta } from "@/modules/orders/images/rules";
import type { ImageDTO } from "@/modules/orders/images/service";
import { ImageDropzone } from "./image-dropzone";
import { ImageGallery } from "./image-gallery";
import { ImageLightbox } from "./image-lightbox";
import { ImageUploadProgress, type UploadStatus } from "./image-upload-progress";
import { PrimaryImageSelector } from "./primary-image-selector";

type Pending = { key: string; name: string; status: UploadStatus; error?: string; file: File };

/** Galeria de uma venda ja salva. `readOnly` (vendas canceladas): apenas visualizar e ampliar. */
export function ImageManager({ orderId, initial, readOnly }: { orderId: string; initial: ImageDTO[]; readOnly: boolean }) {
  const [images, setImages] = useState(initial);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [removing, setRemoving] = useState<ImageDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const replaceFor = useRef<string | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const lastRefresh = useRef(0);

  const refresh = useCallback(async () => {
    const r = await apiFetch<ImageDTO[]>(`/api/orders/${orderId}/images`);
    if (r.ok) setImages(r.data);
  }, [orderId]);

  // URL assinada expirou (pagina aberta por muito tempo): renova a lista, no maximo a cada 10 s.
  const onImageError = useCallback(() => { if (Date.now() - lastRefresh.current > 10_000) { lastRefresh.current = Date.now(); void refresh(); } }, [refresh]);

  const upload = async (p: Pending) => {
    setPending((l) => l.map((x) => (x.key === p.key ? { ...x, status: "uploading", error: undefined } : x)));
    const fd = new FormData(); fd.append("file", p.file); fd.append("id", p.key);
    const r = await apiFetch<ImageDTO>(`/api/orders/${orderId}/images`, { method: "POST", body: fd });
    if (r.ok) { setPending((l) => l.filter((x) => x.key !== p.key)); await refresh(); }
    else setPending((l) => l.map((x) => (x.key === p.key ? { ...x, status: "error", error: r.error } : x)));
  };

  const add = async (files: File[]) => {
    const room = MAX_IMAGES - images.length - pending.length;
    const list: Pending[] = [];
    for (const f of files) {
      const err = validateImageMeta(f);
      if (err) { toast.error(`${f.name}: ${err}`); continue; }
      if (list.length >= room) { toast.error(`Limite de ${MAX_IMAGES} imagens por venda. ${f.name} não foi adicionada.`); continue; }
      list.push({ key: crypto.randomUUID(), name: f.name, status: "queued", file: f });
    }
    setPending((l) => [...l, ...list]);
    for (const p of list) await upload(p); // um por vez: ordem previsivel e a primeira vira principal
  };

  const setPrimary = async (img: ImageDTO) => {
    setBusy(true);
    const r = await apiFetch<ImageDTO[]>(`/api/orders/${orderId}/images/${img.id}/primary`, { method: "PATCH" });
    setBusy(false);
    if (r.ok) { setImages(r.data); toast.success("Imagem principal atualizada."); } else toast.error(r.error);
  };

  const confirmRemove = async () => {
    if (!removing) return;
    setBusy(true);
    const r = await apiFetch(`/api/orders/${orderId}/images/${removing.id}`, { method: "DELETE" });
    setBusy(false);
    if (r.ok || r.status === 404) { toast.success("Imagem removida."); setRemoving(null); await refresh(); } else { toast.error(r.error); setRemoving(null); }
  };

  const doReplace = async (file: File) => {
    const id = replaceFor.current; if (!id) return;
    const err = validateImageMeta(file);
    if (err) { toast.error(`${file.name}: ${err}`); return; }
    setBusy(true);
    const fd = new FormData(); fd.append("file", file);
    const r = await apiFetch<ImageDTO>(`/api/orders/${orderId}/images/${id}`, { method: "PUT", body: fd });
    setBusy(false);
    if (r.ok) { toast.success("Imagem substituída."); await refresh(); } else toast.error(`${r.error} A imagem anterior foi mantida.`);
  };

  return (
    <section aria-labelledby="img-title" className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 id="img-title" className="text-lg font-semibold">Imagens</h2>
        <span className="text-sm text-muted-foreground" data-testid="image-counter">{images.length} de {MAX_IMAGES}</span>
      </div>
      {readOnly && <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">Venda cancelada: as imagens estão disponíveis somente para visualização. Restaure a venda para alterá-las.</p>}

      <ImageGallery images={images} onOpen={setLightbox} onImageError={onImageError}
        renderActions={readOnly ? undefined : (img) => (
          <div className="flex flex-col gap-1">
            <PrimaryImageSelector isPrimary={img.isPrimary} onSelect={() => setPrimary(img)} disabled={busy} label={img.originalFilename} />
            <div className="flex gap-1">
              <Button type="button" size="sm" variant="outline" disabled={busy} aria-label={`Substituir ${img.originalFilename}`} onClick={() => { replaceFor.current = img.id; replaceInput.current?.click(); }}><Replace size={12} aria-hidden /></Button>
              <Button type="button" size="sm" variant="outline" disabled={busy} aria-label={`Remover ${img.originalFilename}`} className="text-red-700" onClick={() => setRemoving(img)}><Trash2 size={12} aria-hidden /></Button>
            </div>
          </div>
        )} />

      {!readOnly && (
        <>
          <input ref={replaceInput} type="file" className="sr-only" aria-label="Arquivo para substituir imagem" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void doReplace(f); }} />
          {pending.length > 0 && (
            <ul className="space-y-1 rounded-lg border bg-white p-3">
              {pending.map((p) => (
                <li key={p.key} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="truncate">{p.name}</span>
                  <span className="flex items-center gap-2"><ImageUploadProgress status={p.status} error={p.error} />
                    {p.status === "error" && <>
                      <Button type="button" size="sm" variant="outline" onClick={() => void upload(p)}>Tentar novamente</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setPending((l) => l.filter((x) => x.key !== p.key))}>Descartar</Button>
                    </>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ImageDropzone onFiles={(f) => void add(f)} remaining={MAX_IMAGES - images.length - pending.length} disabled={busy} />
        </>
      )}

      <ImageLightbox images={images} index={lightbox} onIndex={setLightbox} onClose={() => setLightbox(null)} onImageError={onImageError} />
      <ConfirmDialog open={!!removing} onOpenChange={(o) => !o && !busy && setRemoving(null)} destructive title="Remover imagem?" confirmLabel="Remover" pending={busy}
        description={removing ? `A imagem "${removing.originalFilename}" será removida da venda.${removing.isPrimary && images.length > 1 ? " Outra imagem passará a ser a principal." : ""}` : ""} onConfirm={confirmRemove} />
    </section>
  );
}
