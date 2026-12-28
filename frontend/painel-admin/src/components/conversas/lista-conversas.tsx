"use client";

import Link from "next/link";
import { Headset, UserRound, Users } from "lucide-react";
import type { LinhaConversa } from "@/lib/conversas-lista";
import { ListaEmBlocos } from "./lista-em-blocos";

/** Lista de Conversas do admin: só o que está à vista fica carregado (lista-em-blocos.tsx). */
export function ListaConversas({
  dono,
  so,
  primeiras,
  total,
  aberta,
  modeloHref,
  className,
}: {
  dono: { tipo: "clinica" | "recurso"; id: string };
  so?: "contatos" | "grupos";
  /** O primeiro bloco já vem com a tela. */
  primeiras: LinhaConversa[];
  total: number;
  aberta?: string;
  /** Link de uma conversa, com `__ID__` no lugar do contato. */
  modeloHref: string;
  className: string;
}) {
  return (
    <ListaEmBlocos
      endereco={`/api/conversas/lista?${new URLSearchParams({ tipo: dono.tipo, id: dono.id, ...(so ? { so } : {}) })}`}
      primeiras={primeiras}
      total={total}
      assinatura={(l) => `${l.id}${l.texto}${l.esperando}${l.parada}${l.desligada}`}
      alturaLinha={62}
      dica={so === "grupos" ? "Buscar grupo…" : "Buscar por nome ou telefone…"}
      className={`gap-2 ${className}`}
      classes={{
        campo: "border-2 border-contorno bg-superficie",
        limpar: "hover:bg-superficie-2",
        lista: "cartao",
        bloco: "border-b-2 border-dashed border-linha",
        linhas: "divide-y-2 divide-dashed divide-linha",
      }}
      linha={(l) => <Linha l={l} aberta={l.id === aberta} href={modeloHref.replace("__ID__", l.id)} />}
    />
  );
}

const etiqueta = "rounded-full border-2 border-contorno px-1.5 text-[11px] font-bold";

function Linha({ l, aberta, href }: { l: LinhaConversa; aberta: boolean; href: string }) {
  const Icone = l.icone === "grupo" ? Users : l.icone === "pessoa" ? UserRound : null;
  return (
    <li>
      <Link href={href} scroll={false} prefetch={false} aria-current={aberta ? "true" : undefined} className={`item-lista flex gap-3 px-3 py-2 ${aberta ? "bg-superficie-2" : ""}`}>
        {l.foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagem pequena guardada no banco (data URL)
          <img src={l.foto} alt="" className="size-10 shrink-0 rounded-full border-2 border-contorno object-cover" />
        ) : (
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-contorno bg-secundaria font-titulo font-extrabold text-[#211d3a]">
            {Icone ? <Icone className="size-5" strokeWidth={2.5} /> : l.nome.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-bold">{l.nome}</span>
            {l.ha && <span className="shrink-0 text-xs text-tinta-suave">{l.ha}</span>}
          </span>
          <span className="block truncate text-sm text-tinta-suave">
            {l.quem && <strong>{l.quem}: </strong>}
            {l.texto}
          </span>
          {(l.esperando || l.parada || l.desligada) && (
            <span className="mt-1 flex flex-wrap gap-1">
              {l.esperando && (
                <span className={`inline-flex items-center gap-1 bg-atencao text-[#211d3a] ${etiqueta}`}>
                  <Headset aria-hidden className="size-3" /> esperando humano
                </span>
              )}
              {l.parada && <span className={`bg-superficie ${etiqueta}`}>IA parada nesta conversa</span>}
              {l.desligada && <span className={`bg-superficie ${etiqueta}`}>Resposta desligada aqui</span>}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
