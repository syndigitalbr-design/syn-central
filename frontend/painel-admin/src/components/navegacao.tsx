"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, LayoutDashboard, ScrollText, Server, Settings } from "lucide-react";

const itens = [
  { href: "/dashboard", texto: "Dashboard", Icone: LayoutDashboard },
  { href: "/clinicas", texto: "Clínicas", Icone: Building2 },
  { href: "/servidor", texto: "Servidor", Icone: Server },
  { href: "/auditoria", texto: "Auditoria", Icone: ScrollText },
  { href: "/configuracoes", texto: "Configurações", Icone: Settings },
] as const;

export function Navegacao() {
  const caminho = usePathname();
  return (
    <nav aria-label="Seções do painel" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] md:mx-0 md:flex-col md:overflow-visible md:px-0">
      {itens.map(({ href, texto, Icone }) => {
        const ativo = caminho === href || caminho.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={ativo ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-full border-2 px-3.5 py-1.5 text-[15px] font-bold transition-all ${
              ativo
                ? "border-contorno bg-acao text-acao-texto shadow-[3px_3px_0_var(--sombra)]"
                : "border-transparent text-white/85 hover:translate-x-0.5 hover:bg-white/15 hover:text-white"
            }`}
          >
            <Icone aria-hidden className="size-[18px]" strokeWidth={2.5} />
            {texto}
          </Link>
        );
      })}
    </nav>
  );
}
