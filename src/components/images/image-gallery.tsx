// Galeria da venda: imagem principal grande e miniaturas; clicar abre o lightbox.
"use client";
import { Star } from "lucide-react";
import type { ReactNode } from "react";
import { ImagePlaceholder } from "./image-placeholder";
import type { ImageDTO } from "@/modules/orders/images/service";

/** Imagem principal grande + miniaturas. `renderActions` permite acoplar controles de gerenciamento a cada miniatura. */
export function ImageGallery({ images, onOpen, onImageError, renderActions }: { images: ImageDTO[]; onOpen: (index: number) => void; onImageError?: () => void; renderActions?: (img: ImageDTO) => ReactNode }) {
  if (images.length === 0) return <div className="overflow-hidden rounded-xl border bg-white"><ImagePlaceholder className="aspect-[4/3] w-full" /><p className="p-3 text-center text-sm text-muted-foreground">Esta venda não possui imagens.</p></div>;
  const main = images[0]; // a lista vem com a principal primeiro
  return (
    <div className="space-y-3" data-testid="gallery">
      <button type="button" onClick={() => onOpen(0)} aria-label="Ampliar imagem principal" className="flex w-full items-center justify-center overflow-hidden rounded-xl border bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada temporaria; proporcao preservada */}
        <img src={main.url} alt={`Imagem principal: ${main.originalFilename}`} onError={onImageError} className="max-h-96 w-full object-contain" />
      </button>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {images.map((img, idx) => (
          <li key={img.id} className="space-y-1.5" data-testid="gallery-thumb">
            <button type="button" onClick={() => onOpen(idx)} aria-label={`Ampliar imagem ${idx + 1}`} className={`relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg border bg-slate-100 ${img.isPrimary ? "ring-2 ring-amber-400" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada temporaria */}
              <img src={img.url} alt={img.originalFilename} onError={onImageError} className="h-full w-full object-contain" />
              {img.isPrimary && <span className="absolute left-1 top-1 rounded bg-amber-400 p-0.5 text-white" title="Principal"><Star size={10} fill="currentColor" aria-hidden /><span className="sr-only">Principal</span></span>}
            </button>
            {renderActions?.(img)}
          </li>
        ))}
      </ul>
    </div>
  );
}
