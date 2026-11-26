"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS: [string, string][] = [
  ["/", "Início"],
  ["/dashboard", "Dashboard"],
  ["/conversas", "Conversas"],
  ["/whatsapp", "WhatsApp"],
  ["/configuracoes", "Configurações"],
];

/** Menu do topo do painel do cliente (pílulas; quebra linha no celular, nada de rolar para o lado). */
export function MenuCliente() {
  const caminho = usePathname().replace(/^\/portal/, "") || "/";
  return (
    <nav aria-label="Menu" className="flex flex-wrap gap-1 rounded-[1.4rem] border-2 border-linha bg-superficie/70 p-1 backdrop-blur">
      {ITENS.map(([href, nome]) => {
        const atual = href === "/" ? caminho === "/" : caminho.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={atual ? "page" : undefined}
            className={`rounded-full px-3 py-2 text-[13px] font-semibold transition sm:px-4 sm:text-sm ${atual ? "bg-acao text-acao-texto shadow-sm" : "text-tinta-suave hover:bg-superficie-2 hover:text-tinta"}`}
          >
            {nome}
          </Link>
        );
      })}
    </nav>
  );
}
