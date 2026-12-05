// Menu lateral fixo (desktop).
import Link from "next/link";
import { Brand } from "./brand";
import { NavLinks } from "./nav-links";

export function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-sidebar p-4 text-sidebar-foreground md:flex">
      <Link href="/admin/dashboard" className="mb-8 px-2 pt-2 text-lg text-white"><Brand onDark /></Link>
      <NavLinks />
    </aside>
  );
}
