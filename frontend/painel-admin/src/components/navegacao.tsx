"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ContactRound, House, LayoutDashboard, ScrollText, Server, Settings } from "lucide-react";

// cada seção com a sua cor (amarelo / turquesa / roxo claro), para o menu não ficar só roxo
const itens = [
  { href: "/inicio", texto: "Início", Icone: House, cor: "bg-acao" },
  { href: "/clinicas", texto: "Clientes", Icone: Building2, cor: "bg-secundaria" },
  { href: "/servidor", texto: "Servidor", Icone: Server, cor: "bg-acao" },
  { href: "/dashboard", texto: "Dashboard", Icone: LayoutDashboard, cor: "bg-secundaria" },
  { href: "/operacao", texto: "Operação", Icone: ContactRound, cor: "bg-acao" },
  { href: "/auditoria", texto: "Auditoria", Icone: ScrollText, cor: "bg-[#9d8cf0]" },
  { href: "/configuracoes", texto: "Configurações", Icone: Settings, cor: "bg-[#9d8cf0]" },
] as const;

export function Navegacao({ vertical = false }: { vertical?: boolean }) {
  const caminho = usePathname();
  return (
    <nav
      aria-label="Seções do painel"
      className={vertical ? "flex flex-col gap-1" : "-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] md:mx-0 md:flex-col md:overflow-visible md:px-0"}
    >
      {itens.map(({ href, texto, Icone, cor }) => {
        const ativo = caminho === href || caminho.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={ativo ? "page" : undefined}
            className={`group flex shrink-0 items-center gap-2.5 rounded-full border-2 py-1 pr-3.5 pl-1 text-[15px] font-bold transition-all ${
              ativo
                ? "border-contorno bg-lateral-ativo text-lateral-tinta shadow-[3px_3px_0_var(--sombra)]"
                : "border-transparent text-lateral-suave hover:translate-x-0.5 hover:bg-lateral-realce hover:text-lateral-tinta"
            }`}
          >
            <span
              className={`grid size-7 place-items-center rounded-full border-2 border-contorno text-[#211d3a] ${cor} ${
                ativo ? "" : "opacity-80 group-hover:opacity-100"
              }`}
            >
              <Icone aria-hidden className="size-4" strokeWidth={2.5} />
            </span>
            {texto}
          </Link>
        );
      })}
    </nav>
  );
}
