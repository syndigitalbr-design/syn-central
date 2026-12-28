"use client";

import Link from "next/link";
import { Bot, UserRound } from "lucide-react";
import { ListaEmBlocos } from "@/components/conversas/lista-em-blocos";
import type { Filtro, LinhaCliente } from "@/lib/cliente/conversas-lista";
import { FotoContato } from "../ui";

/** Lista de conversas do cliente: só o que está à vista fica carregado (a mesma peça do admin). */
export function ListaDoCliente({ filtro, primeiras, total, aberta, vazio }: { filtro: Filtro; primeiras: LinhaCliente[]; total: number; aberta?: string; vazio: string }) {
  return (
    <ListaEmBlocos
      endereco={`/api/portal/conversas?filtro=${filtro}`}
      primeiras={primeiras}
      total={total}
      assinatura={(l) => `${l.id}${l.texto}${l.naoLidas}${l.origem}`}
      alturaLinha={68}
      dica="Buscar por nome ou número"
      vazio={vazio}
      className="flex-1"
      classes={{
        busca: "m-3",
        campo: "border border-linha bg-superficie-2 text-tinta outline-none placeholder:text-tinta-suave focus:border-azul",
        limpar: "hover:bg-realce",
        lista: "border-t border-linha",
        bloco: "border-b border-linha",
        linhas: "divide-y divide-linha",
      }}
      linha={(l) => <Linha l={l} atual={l.id === aberta} href={`/conversas?${new URLSearchParams({ ...(filtro === "todas" ? {} : { filtro }), c: l.id })}`} />}
    />
  );
}

function Linha({ l, atual, href }: { l: LinhaCliente; atual: boolean; href: string }) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        prefetch={false}
        aria-current={atual ? "true" : undefined}
        className={`flex items-center gap-3 px-3.5 py-3 transition ${atual ? "bg-azul/10" : "hover:bg-realce"}`}
      >
        <FotoContato foto={l.foto} className="size-11" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-tinta">
              {l.nome}
              {l.semNome && <span className="ml-1.5 rounded-full bg-superficie-2 px-1.5 py-px align-middle text-[10.5px] font-medium text-tinta-suave">sem nome</span>}
            </span>
            <span className={`shrink-0 text-[11px] ${l.naoLidas ? "font-semibold text-[#2f7d57]" : "text-tinta-suave"}`}>{l.quando}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className="flex min-w-0 flex-1 items-center gap-1 text-[12.5px] text-tinta-suave">
              {l.origem === "ia" && <Bot aria-label="IA:" className="size-3.5 shrink-0 text-azul" />}
              {l.origem === "humano" && <UserRound aria-label="Equipe:" className="size-3.5 shrink-0 text-laranja-suave" />}
              <span className="truncate">{l.texto}</span>
            </span>
            {l.naoLidas > 0 && (
              <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#25d366] px-1.5 text-[11px] font-bold text-[#0b141a]">{l.naoLidas > 99 ? "99+" : l.naoLidas}</span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}
