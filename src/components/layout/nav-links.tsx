// Lista de links do menu lateral, destacando a página atual.
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/config/nav";
import { cn } from "@/lib/utils";

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  // Ativo: correspondencia exata, ou prefixo quando nenhum item mais especifico corresponde.
  const all = NAV.flatMap((g) => g.items.map((i) => i.href));
  const active = all.filter((h) => path === h || path.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
  return (
    <nav aria-label="Menu principal" className="space-y-6">
      {NAV.map((g) => (
        <div key={g.title}>
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">{g.title}</p>
          <ul className="space-y-1">
            {g.items.map(({ label, href, icon: Icon }) => (
              <li key={href}>
                <Link href={href} onClick={onNavigate} aria-current={active === href ? "page" : undefined}
                  className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-sidebar-accent hover:text-white",
                    active === href && "bg-sidebar-accent text-white ring-1 ring-[var(--brand-cyan)]/50")}>
                  <Icon size={18} aria-hidden className={active === href ? "text-[var(--brand-cyan)]" : ""} />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
