"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChartNoAxesColumn, House, Menu, MessageSquareText, MessagesSquare, Settings, Users, Workflow, X } from "lucide-react";

const ITENS: [string, string, typeof House][] = [
  ["/", "Início", House],
  ["/atendimentos", "Atendimentos", MessageSquareText],
  ["/conversas", "Conversas", MessagesSquare],
  ["/automacoes", "Automações IA", Workflow],
  ["/clientes", "Clientes", Users],
  ["/relatorios", "Relatórios", ChartNoAxesColumn],
  ["/configuracoes", "Configurações", Settings],
];

/** Itens do menu lateral (o atual com o degradê azul e a barrinha à esquerda). */
export function ItensMenu({ aoClicar }: { aoClicar?: () => void }) {
  const caminho = usePathname().replace(/^\/portal/, "") || "/";
  return (
    <nav aria-label="Menu" className="space-y-1">
      {ITENS.map(([href, nome, Icone]) => {
        const atual = href === "/" ? caminho === "/" : caminho.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={aoClicar}
            aria-current={atual ? "page" : undefined}
            className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-all duration-200 ${
              atual
                ? "bg-gradient-to-r from-[#1d3fa8] via-[#14286b] to-transparent font-semibold text-white shadow-[inset_0_0_0_1px_rgb(59_130_246/0.35)]"
                : "text-[#b6c0dc] hover:bg-white/5 hover:text-white"
            }`}
          >
            {atual && <span aria-hidden className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-[#3b82f6]" />}
            <Icone className={`size-[18px] transition-transform duration-200 group-hover:scale-110 ${atual ? "text-white" : "text-[#9aa6c8] group-hover:text-[#93c5fd]"}`} strokeWidth={1.8} />
            {nome}
          </Link>
        );
      })}
    </nav>
  );
}

/** No celular: barra do topo com o logo e o botão do menu (abre por cima). */
export function MenuCelular({ logo, rodape }: { logo: ReactNode; rodape: ReactNode }) {
  // os itens do menu fecham a gaveta ao clicar (ItensMenu aoClicar)
  const [aberto, setAberto] = useState(false);
  return (
    <div className="syn-escuro lg:hidden">
      <div className="flex items-center justify-between border-b border-linha bg-[#070c1d] px-4 py-3">
        {logo}
        <button type="button" onClick={() => setAberto(true)} aria-label="Abrir o menu" className="rounded-xl p-2 text-white hover:bg-white/5">
          <Menu className="size-6" />
        </button>
      </div>
      {aberto && (
        <div className="fixed inset-0 z-50 flex">
          <button type="button" aria-label="Fechar o menu" className="flex-1 bg-black/60" onClick={() => setAberto(false)} />
          <aside className="syn-surgir order-first flex h-full w-72 max-w-[85vw] flex-col gap-6 border-r border-linha bg-[#070c1d] p-5">
            <div className="flex items-center justify-between">
              {logo}
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="rounded-xl p-2 text-white hover:bg-white/5">
                <X className="size-5" />
              </button>
            </div>
            <ItensMenu aoClicar={() => setAberto(false)} />
            <div className="mt-auto">{rodape}</div>
          </aside>
        </div>
      )}
    </div>
  );
}
