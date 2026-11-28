"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChartNoAxesColumn, House, KanbanSquare, Menu, MessagesSquare, Settings, Smartphone, X } from "lucide-react";

const ITENS: [string, string, typeof House][] = [
  ["/", "Início", House],
  ["/conversas", "Conversas", MessagesSquare],
  ["/crm", "CRM", KanbanSquare],
  ["/relatorios", "Relatórios", ChartNoAxesColumn],
  ["/whatsapp", "WhatsApp", Smartphone],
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
            className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-all duration-200 ${
              atual ? "bg-[#2563eb]/12 font-semibold text-azul" : "text-tinta-media hover:bg-realce hover:text-tinta"
            }`}
          >
            {atual && <span aria-hidden className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-[#3b82f6]" />}
            <Icone className={`size-[18px] transition-transform duration-200 group-hover:scale-110 ${atual ? "text-azul" : "text-tinta-suave group-hover:text-azul"}`} strokeWidth={1.9} />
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
    <div className="lg:hidden">
      <div className="flex items-center justify-between border-b border-linha bg-superficie px-4 py-3">
        {logo}
        <button type="button" onClick={() => setAberto(true)} aria-label="Abrir o menu" className="rounded-xl p-2 text-tinta hover:bg-realce">
          <Menu className="size-6" />
        </button>
      </div>
      {aberto && (
        <div className="fixed inset-0 z-50 flex">
          <button type="button" aria-label="Fechar o menu" className="flex-1 bg-black/60" onClick={() => setAberto(false)} />
          <aside className="syn-surgir order-first flex h-full w-72 max-w-[85vw] flex-col gap-6 border-r border-linha bg-superficie p-5">
            <div className="flex items-center justify-between">
              {logo}
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="rounded-xl p-2 text-tinta hover:bg-realce">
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
