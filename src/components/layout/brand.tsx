import { Box } from "lucide-react";

// Marca provisoria (logotipo definitivo pendente de envio pelo administrador).
export function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-[var(--brand-orange)] text-white"><Box size={18} aria-hidden /></span>
      <span>Bert<span className="text-[var(--brand-orange)]">Cruz</span>3D</span>
    </span>
  );
}
