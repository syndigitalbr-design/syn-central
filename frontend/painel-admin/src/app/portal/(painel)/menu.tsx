"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BookOpen, Bot, CalendarDays, CalendarHeart, ClipboardList, Clock, ChartNoAxesColumn, FileSignature, House, KanbanSquare, Lock, Menu, MessagesSquare, ScrollText, Settings, Smartphone, Tag, UserCheck, UtensilsCrossed, X } from "lucide-react";

const ITENS: [string, string, typeof House][] = [
  ["/", "Início", House],
  ["/conversas", "Conversas", MessagesSquare],
  ["/crm", "CRM", KanbanSquare],
  ["/agenda", "Agenda", CalendarDays],
  // 18/12/2026: só aparece para quem tem as reservas de mesa ligadas pela SYN
  ["/reservas", "Reservas", UtensilsCrossed],
  ["/datas-especiais", "Datas especiais", CalendarHeart],
  // 28/12/2026: só a Rock's e a SYN (lib/exclusivos.ts)
  ["/cardapio", "Cardápio", ScrollText],
  // 29/12/2026: junto com o Cardápio, para os mesmos clientes
  ["/precos", "Preços", Tag],
  // 28/12/2026: só aparece para quem tem a tela Catálogos ligada pela SYN
  ["/catalogos", "Catálogos", BookOpen],
  ["/relatorios", "Relatórios", ChartNoAxesColumn],
  ["/minha-ia", "Minha IA", Bot],
  // 31/12/2026: todos os clientes
  ["/horario-ia", "Horário da IA", Clock],
  ["/contatos-ia", "Contatos da IA", UserCheck],
  ["/formulario", "Formulários", ClipboardList],
  ["/whatsapp", "WhatsApp", Smartphone],
  ["/contrato", "Contrato", FileSignature],
  ["/configuracoes", "Configurações", Settings],
];

/**
 * Itens do menu lateral (o atual com o degradê azul e a barrinha à esquerda). `bloqueados` = os
 * caminhos que o plano do cliente não libera: continuam no menu, com cadeado (ao abrir, a tela
 * mostra o convite para mudar de plano).
 */
/** `formulario`: pendente = a SYN enviou e falta responder (mostra o selo). O item aparece sempre (09/12/2026). */
export function ItensMenu({ aoClicar, bloqueados = [], formulario, reservas = false, catalogos = false, cardapio = false }: { aoClicar?: () => void; bloqueados?: string[]; formulario?: "pendente" | "ok" | null; reservas?: boolean; catalogos?: boolean; cardapio?: boolean }) {
  const caminho = usePathname().replace(/^\/portal/, "") || "/";
  return (
    <nav aria-label="Menu" className="space-y-1">
      {ITENS.filter(([href]) => (href !== "/reservas" || reservas) && (href !== "/catalogos" || catalogos) && ((href !== "/cardapio" && href !== "/precos") || cardapio)).map(([href, nome, Icone]) => {
        const atual = href === "/" ? caminho === "/" : caminho.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={aoClicar}
            aria-current={atual ? "page" : undefined}
            className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition-all duration-200 ${
              atual ? "bg-azul/12 font-semibold text-azul" : "text-tinta-media hover:bg-realce hover:text-tinta"
            }`}
          >
            {atual && <span aria-hidden className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-marca" />}
            <Icone className={`size-[18px] transition-transform duration-200 group-hover:scale-110 ${atual ? "text-azul" : "text-tinta-suave group-hover:text-azul"}`} strokeWidth={1.9} />
            {nome}
            {href === "/formulario" && formulario === "pendente" && (
              <span title="A SYN está esperando as suas respostas" className="ml-auto rounded-full bg-[#b4403a] px-1.5 text-[10.5px] font-bold text-white">
                responder
              </span>
            )}
            {bloqueados.includes(href) && (
              <span title="Não incluso no seu plano" className="ml-auto grid size-5 place-items-center rounded-full bg-[#a9701f]/15 text-laranja-suave">
                <Lock className="size-3" strokeWidth={2.4} aria-label="(não incluso no seu plano)" />
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/** No celular: barra do topo com o logo e o botão do menu (abre por cima). */
export function MenuCelular({ logo, rodape, bloqueados = [], formulario, sino, reservas = false, catalogos = false, cardapio = false }: { logo: ReactNode; rodape: ReactNode; bloqueados?: string[]; formulario?: "pendente" | "ok" | null; sino?: ReactNode; reservas?: boolean; catalogos?: boolean; cardapio?: boolean }) {
  // os itens do menu fecham a gaveta ao clicar (ItensMenu aoClicar)
  const [aberto, setAberto] = useState(false);
  return (
    <div className="lg:hidden">
      <div className="flex items-center justify-between border-b border-linha bg-superficie px-4 py-3">
        {logo}
        <div className="flex items-center gap-1">
          {sino}
          <button type="button" onClick={() => setAberto(true)} aria-label="Abrir o menu" className="rounded-xl p-2 text-tinta hover:bg-realce">
            <Menu className="size-6" />
          </button>
        </div>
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
            <ItensMenu aoClicar={() => setAberto(false)} bloqueados={bloqueados} formulario={formulario} reservas={reservas} catalogos={catalogos} cardapio={cardapio} />
            <div className="mt-auto">{rodape}</div>
          </aside>
        </div>
      )}
    </div>
  );
}
