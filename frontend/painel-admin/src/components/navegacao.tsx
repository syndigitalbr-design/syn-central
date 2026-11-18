"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ScrollText, Server } from "lucide-react";

const itens = [
  { href: "/clinicas", texto: "Clínicas", Icone: Building2 },
  { href: "/servidor", texto: "Servidor", Icone: Server },
  { href: "/auditoria", texto: "Auditoria", Icone: ScrollText },
] as const;

export function Navegacao() {
  const caminho = usePathname();
  return (
    <nav aria-label="Seções do painel" className="flex gap-1 md:flex-col">
      {itens.map(({ href, texto, Icone }) => {
        const ativo = caminho === href || caminho.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={ativo ? "page" : undefined}
            className={`flex items-center gap-3 rounded-campo px-3 py-2 text-[15px] transition-colors ${
              ativo ? "bg-white/12 font-semibold text-white" : "text-white/70 hover:bg-white/6 hover:text-white"
            }`}
          >
            <Icone aria-hidden className="size-4" />
            {texto}
          </Link>
        );
      })}
    </nav>
  );
}
