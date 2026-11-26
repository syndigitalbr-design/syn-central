"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS: [string, string][] = [
  ["/", "Início"],
  ["/conversas", "Conversas"],
  ["/whatsapp", "WhatsApp"],
  ["/relatorio", "Relatório"],
];

/** Menu do topo do painel do cliente (pílulas; a atual em verde). */
export function MenuCliente() {
  const caminho = usePathname().replace(/^\/portal/, "") || "/";
  return (
    <nav aria-label="Menu" className="flex flex-wrap gap-1 rounded-full bg-white/70 p-1 shadow-[inset_0_0_0_1px_var(--p-linha)] backdrop-blur">
      {ITENS.map(([href, nome]) => {
        const atual = href === "/" ? caminho === "/" : caminho.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={atual ? "page" : undefined}
            className={`rounded-full px-3 py-2 text-[13px] font-semibold transition sm:px-4 sm:text-sm ${atual ? "bg-p-marca text-white shadow-sm" : "text-p-suave hover:bg-p-marca-suave hover:text-p-marca"}`}
          >
            {nome}
          </Link>
        );
      })}
    </nav>
  );
}
