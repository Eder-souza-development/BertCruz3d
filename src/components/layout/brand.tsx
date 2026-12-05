// Marca: ícone recortado da logo oficial (public/logo-mark.png) + nome. A logo completa fica em public/logo.png.
/** onDark: fundo escuro (menu lateral/hero) usa o ciano da logo; fundo claro usa o violeta. */
export function Brand({ className = "", onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- ativo estatico local e pequeno */}
      <img src="/logo-mark.png" alt="" width={32} height={32} className="size-8 rounded-lg" />
      <span>Bert<span className={onDark ? "text-[var(--brand-cyan)]" : "text-[var(--brand-accent)]"}>Cruz</span>3D</span>
    </span>
  );
}
