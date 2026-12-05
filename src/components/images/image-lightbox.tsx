// Visualização ampliada com setas, teclado (←, →, Esc) e renovação da URL assinada se expirar.
"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { ImageDTO } from "@/modules/orders/images/service";

export function ImageLightbox({ images, index, onIndex, onClose, onImageError }: { images: ImageDTO[]; index: number | null; onIndex: (i: number) => void; onClose: () => void; onImageError?: () => void }) {
  const open = index !== null && images.length > 0;
  const i = index ?? 0;
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onIndex((i + 1) % images.length);
      if (e.key === "ArrowLeft") onIndex((i - 1 + images.length) % images.length);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, i, images.length, onIndex]);

  const cur = images[i];
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl sm:max-w-4xl">
        <DialogTitle className="sr-only">Imagem ampliada</DialogTitle>
        <DialogDescription className="sr-only">Use as setas do teclado para navegar e Esc para fechar.</DialogDescription>
        {cur && (
          <div className="space-y-3">
            <div className="flex max-h-[70vh] items-center justify-center overflow-hidden rounded-lg bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada temporaria; proporcao preservada */}
              <img src={cur.url} alt={cur.originalFilename} data-testid="lightbox-image" onError={onImageError} className="max-h-[70vh] w-auto max-w-full object-contain" />
            </div>
            <div className="flex items-center justify-between">
              <Button type="button" variant="outline" size="sm" onClick={() => onIndex((i - 1 + images.length) % images.length)} disabled={images.length < 2} aria-label="Imagem anterior"><ChevronLeft size={16} /></Button>
              <p className="text-sm text-muted-foreground" aria-live="polite">{i + 1} de {images.length}{cur.isPrimary ? " · principal" : ""} · {cur.originalFilename}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => onIndex((i + 1) % images.length)} disabled={images.length < 2} aria-label="Próxima imagem"><ChevronRight size={16} /></Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
