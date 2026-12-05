// Espaço reservado quando a venda não tem imagem.
import { ImageOff } from "lucide-react";

export function ImagePlaceholder({ className = "" }: { className?: string }) {
  return (
    <div role="img" aria-label="Sem imagem" className={`flex items-center justify-center bg-slate-100 text-slate-400 ${className}`}>
      <ImageOff size={28} aria-hidden />
    </div>
  );
}
