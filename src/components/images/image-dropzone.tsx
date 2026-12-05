// Área de arrastar-e-soltar (ou clicar) para escolher imagens; respeita o limite restante.
"use client";
import { ImagePlus } from "lucide-react";
import { useId, useRef, useState } from "react";
import { ALLOWED_MIME } from "@/modules/orders/images/rules";

export function ImageDropzone({ onFiles, disabled, remaining, multiple = true }: { onFiles: (files: File[]) => void; disabled?: boolean; remaining: number; multiple?: boolean }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const blocked = disabled || remaining <= 0;
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); if (!blocked) setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!blocked) onFiles(Array.from(e.dataTransfer.files)); }}
      className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition ${over ? "border-blue-600 bg-blue-50" : "border-slate-300 bg-slate-50"} ${blocked ? "opacity-60" : ""}`}
    >
      <ImagePlus aria-hidden className="text-slate-500" />
      <label htmlFor={id} className={`text-sm font-medium ${blocked ? "" : "cursor-pointer text-blue-700 hover:underline"}`}>
        {remaining <= 0 ? "Limite de 5 imagens atingido" : "Arraste imagens aqui ou clique para selecionar"}
      </label>
      <input ref={input} id={id} type="file" className="sr-only" multiple={multiple} disabled={blocked} accept={ALLOWED_MIME.join(",")}
        onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      <p className="text-xs text-muted-foreground">JPG, JPEG, PNG ou WEBP · até 5 MB cada · {remaining > 0 ? `mais ${remaining} ${remaining === 1 ? "imagem" : "imagens"}` : "sem espaço restante"}</p>
    </div>
  );
}
