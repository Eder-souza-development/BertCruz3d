// Campo de busca com ícone de lupa.
"use client";
import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";

export function SearchInput(props: ComponentProps<typeof Input>) {
  return (
    <div className="relative">
      <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <Input type="search" className="pl-9" aria-label={props["aria-label"] ?? "Pesquisar"} {...props} />
    </div>
  );
}
