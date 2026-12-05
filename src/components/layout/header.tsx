// Cabeçalho do painel: menu em gaveta no celular, nome do administrador e botão Sair.
"use client";
import { LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { logoutAction } from "@/modules/auth/actions";
import { Brand } from "./brand";
import { NavLinks } from "./nav-links";

export function Header({ fullName, email }: { fullName: string; email: string }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="flex h-16 items-center justify-between border-b bg-white px-4 md:px-8">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menu" />}><Menu /></SheetTrigger>
        <SheetContent side="left" className="w-72 border-0 bg-sidebar p-4 text-sidebar-foreground">
          <SheetHeader className="p-0"><SheetTitle className="text-white"><Link href="/admin/dashboard" onClick={() => setOpen(false)}><Brand onDark /></Link></SheetTitle></SheetHeader>
          <div className="mt-6"><NavLinks onNavigate={() => setOpen(false)} /></div>
        </SheetContent>
      </Sheet>
      <div className="hidden md:block" />
      <div className="flex items-center gap-3">
        <div className="text-right leading-tight">
          <p className="text-sm font-semibold text-foreground">{fullName}</p>
          <p className="text-xs text-muted-foreground">{email}</p>
        </div>
        <form action={logoutAction}>
          <Button type="submit" variant="outline" size="sm"><LogOut size={16} aria-hidden /> Sair</Button>
        </form>
      </div>
    </header>
  );
}
