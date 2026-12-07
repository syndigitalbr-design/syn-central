"use client";

import { createContext, use, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { haQuanto, reais } from "@/lib/formato";
import { acaoMoverEtapa } from "./acoes";

export type Etapa = (typeof import("@/db/schema").ETAPAS_CRM)[number];

/** Endereço da Operação com os filtros: o cartão abre a ficha ao lado (?lead=<id>). */
const BaseLead = createContext("/operacao");
const hrefLead = (base: string, id: string) =>
  `${base}${base.includes("?") ? "&" : "?"}lead=${id}`;

export type CartaoContato = {
  id: string;
  empresa: string;
  responsavel: string | null;
  cidade: string | null;
  etapa: Etapa;
  valorMensalCentavos: number;
  proximoContato: string | null;
  clinicaId: string | null;
  /** "ativa", "em implantação"… ou "apagada"; null = não virou clínica. */
  situacaoClinica: string | null;
  /** Etapa 2 (24/11/2026): temperatura e se está atrasado (sem contato há dias ou follow-up vencido). */
  temperatura?: "frio" | "morno" | "quente";
  atrasado?: boolean;
  /** 05/12/2026: pediu contato pelo site e ninguém chamou ainda (ISO do pedido). Cartão em destaque. */
  pedidoSite?: string | null;
};

const COR_TEMPERATURA = {
  frio: "bg-[#7fd1ff]",
  morno: "bg-acao",
  quente: "bg-falha",
} as const;

const COR_ETAPA: Record<Etapa, string> = {
  lead_frio: "bg-[#9d8cf0]",
  primeiro_contato: "bg-[#b3a6f5]",
  nao_respondeu: "bg-[#c9c2d6]",
  respondeu: "bg-[#7fd1ff]",
  conversando: "bg-acao",
  reuniao: "bg-[#ffd479]",
  proposta: "bg-[#ff9f43]",
  negociacao: "bg-[#ff7f50]",
  fechado: "bg-secundaria",
  perdido: "bg-apagado",
};

/** A mesma cor da bolinha da etapa, para o fundo do cartão (02/12/2026: bater o olho e diferenciar). */
const TOM_ETAPA: Record<Etapa, string> = {
  lead_frio: "#9d8cf0",
  primeiro_contato: "#b3a6f5",
  nao_respondeu: "#c9c2d6",
  respondeu: "#7fd1ff",
  conversando: "var(--acao)",
  reuniao: "#ffd479",
  proposta: "#ff9f43",
  negociacao: "#ff7f50",
  fechado: "var(--secundaria)",
  perdido: "var(--apagado)",
};
const fundoDaEtapa = (e: Etapa) => ({ background: `color-mix(in srgb, ${TOM_ETAPA[e]} 30%, var(--superficie))` });

/** Hora do último arraste: o clique que vem junto com o soltar não abre a ficha. */
let ultimoArraste = 0;

/**
 * Quadro da Operação: arraste o cartão para a coluna da etapa.
 * Mouse: clique e arraste. Celular: segure o cartão um instante e arraste.
 * Teclado: Tab até o cartão, Espaço para pegar, setas para escolher a coluna, Espaço para soltar.
 */
export function QuadroOperacao({
  contatos,
  etapas,
  nomes,
  hoje,
  baseLead = "/operacao",
}: {
  /** Endereço da Operação com os filtros, para abrir a ficha ao lado (?lead=<id>). */
  baseLead?: string;
  contatos: CartaoContato[];
  etapas: readonly Etapa[];
  nomes: Record<Etapa, string>;
  hoje: string;
}) {
  // mudança feita aqui e ainda não confirmada pelo servidor (o cartão já aparece na coluna nova)
  const [movidos, setMovidos] = useState<Record<string, Etapa>>({});
  // chegou a lista nova do servidor (inclusive o que o sócio moveu): ela vale, o que era só local some
  const [listaAnterior, setListaAnterior] = useState(contatos);
  if (listaAnterior !== contatos) {
    setListaAnterior(contatos);
    setMovidos({});
  }
  const [arrastando, setArrastando] = useState<CartaoContato | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [, comecar] = useTransition();

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), // clique simples continua abrindo a ficha
    useSensor(TouchSensor, {
      activationConstraint: { delay: 220, tolerance: 8 },
    }), // deslizar continua rolando
    useSensor(KeyboardSensor),
  );

  const etapaDe = (c: CartaoContato) => {
    const m = movidos[c.id];
    return m && m !== c.etapa ? m : c.etapa;
  };

  const aoComecar = (e: DragStartEvent) => {
    setErro(null);
    setArrastando(contatos.find((c) => c.id === e.active.id) ?? null);
  };

  const aoSoltar = (e: DragEndEvent) => {
    ultimoArraste = Date.now();
    setArrastando(null);
    const c = contatos.find((x) => x.id === e.active.id);
    const destino = e.over?.id as Etapa | undefined;
    if (!c || !destino || destino === etapaDe(c)) return;
    const antes = etapaDe(c);
    setMovidos((m) => ({ ...m, [c.id]: destino }));
    comecar(async () => {
      try {
        await acaoMoverEtapa(c.id, destino);
      } catch {
        setMovidos((m) => ({ ...m, [c.id]: antes }));
        setErro(`Não deu para mover “${c.empresa}”. Tente de novo.`);
      }
    });
  };

  return (
    <BaseLead value={baseLead}>
      <DndContext
        id="quadro-operacao"
        sensors={sensores}
        onDragStart={aoComecar}
        onDragEnd={aoSoltar}
        onDragCancel={() => setArrastando(null)}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "Para mover, aperte espaço, use as setas para escolher a etapa e aperte espaço de novo. Esc cancela.",
          },
          announcements: {
            onDragStart: ({ active }) =>
              `Pegou ${nomeDo(contatos, active.id)}.`,
            onDragOver: ({ over }) =>
              over ? `Sobre ${nomes[over.id as Etapa]}.` : "Fora das etapas.",
            onDragEnd: ({ active, over }) =>
              over
                ? `${nomeDo(contatos, active.id)} foi para ${nomes[over.id as Etapa]}.`
                : "Não mudou de etapa.",
            onDragCancel: () => "Cancelado. Não mudou de etapa.",
          },
        }}
      >
        {erro && (
          <p
            role="alert"
            className="mb-3 rounded-xl border-2 border-contorno bg-falha/20 px-3 py-2 text-sm font-bold"
          >
            {erro}
          </p>
        )}
        <p className="mb-2 text-sm text-tinta-suave">
          Arraste os cartões entre as etapas. No celular, segure o cartão um
          instante antes de arrastar.
        </p>
        {/* grade fixa: 3 por linha no computador (as 8 etapas; o lead frio virou um resumo acima, 04/12/2026), 2 no tablet, 1 no celular;
            colunas da mesma linha com a mesma altura; nada de rolar para o lado */}
        <div className="grid grid-cols-1 gap-3 pb-2 sm:grid-cols-2 lg:grid-cols-3">
          {etapas.map((etapa) => (
            <Coluna
              key={etapa}
              etapa={etapa}
              nome={nomes[etapa]}
              // quem pediu contato pelo site fica no topo da coluna
              cartoes={contatos
                .filter((c) => etapaDe(c) === etapa)
                .map((c) => ({ ...c, etapa }))
                .sort((a, b) => Number(!!b.pedidoSite) - Number(!!a.pedidoSite))}
              hoje={hoje}
              idArrastando={arrastando?.id ?? null}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={{ duration: 180 }}>
          {arrastando && (
            <div className="rotate-2 cursor-grabbing">
              <Cartao
                c={{ ...arrastando, etapa: etapaDe(arrastando) }}
                hoje={hoje}
                levantado
              />
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </BaseLead>
  );
}

const LIMITE_COLUNA = 15;

const nomeDo = (contatos: CartaoContato[], id: string | number) =>
  contatos.find((c) => c.id === id)?.empresa ?? "o cartão";

function Coluna({
  etapa,
  nome,
  cartoes,
  hoje,
  idArrastando,
}: {
  etapa: Etapa;
  nome: string;
  cartoes: CartaoContato[];
  hoje: string;
  idArrastando: string | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: etapa });
  // 04/12/2026: até 15 cartões por coluna; o resto abre no "+N ver mais"
  const [todos, setTodos] = useState(false);
  const visiveis = todos ? cartoes : cartoes.slice(0, LIMITE_COLUNA);
  const escondidos = cartoes.length - visiveis.length;
  return (
    <section
      ref={setNodeRef}
      aria-label={nome}
      className={`flex min-w-0 flex-col rounded-painel border-2 bg-superficie/60 transition-colors ${
        isOver ? "border-acao bg-acao/10" : "border-contorno"
      }`}
    >
      {/* 03/12/2026: cabeçalho de altura fixa; o total por mês fica numa linha própria e sempre
          ocupa o mesmo espaço (não aumenta a borda quando aparece) */}
      <header className="border-b-2 border-contorno px-3 py-2">
        <span className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2 font-titulo leading-tight font-extrabold">
            <span className={`size-3 shrink-0 rounded-full border-2 border-contorno ${COR_ETAPA[etapa]}`} aria-hidden />
            <span className="truncate">{nome}</span>
          </span>
          <span className="shrink-0 rounded-full bg-superficie-2 px-2 text-sm font-bold tabular-nums">{cartoes.length}</span>
        </span>
        <span className="mt-0.5 block h-4 truncate text-[11px] leading-4 font-bold text-tinta-suave tabular-nums">
          {cartoes.some((c) => c.valorMensalCentavos > 0) ? `${reais(cartoes.reduce((t, c) => t + c.valorMensalCentavos, 0))}/mês` : ""}
        </span>
      </header>
      <ul className="max-h-[60dvh] min-h-24 flex-1 space-y-2 overflow-y-auto p-2">
        {cartoes.length === 0 && (
          <li className="rounded-xl border-2 border-dashed border-linha px-1 py-4 text-center text-sm text-tinta-suave">
            {isOver ? "Solte aqui" : "Vazio"}
          </li>
        )}
        {visiveis.map((c) => (
          <CartaoArrastavel
            key={c.id}
            c={c}
            hoje={hoje}
            escondido={c.id === idArrastando}
          />
        ))}
        {(escondidos > 0 || todos) && cartoes.length > LIMITE_COLUNA && (
          <li>
            <button
              type="button"
              onClick={() => setTodos((v) => !v)}
              className="w-full rounded-xl border-2 border-dashed border-linha-forte px-2 py-1.5 text-sm font-bold hover:bg-superficie-2"
            >
              {todos ? "ver menos" : `+${escondidos} ver mais`}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}

function CartaoArrastavel({
  c,
  hoje,
  escondido,
}: {
  c: CartaoContato;
  hoje: string;
  escondido: boolean;
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: c.id });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-roledescription="cartão arrastável"
      className={`cursor-grab rounded-xl outline-offset-2 active:cursor-grabbing ${escondido ? "opacity-30" : ""}`}
    >
      <Cartao c={c} hoje={hoje} />
    </li>
  );
}

function Cartao({
  c,
  hoje,
  levantado = false,
}: {
  c: CartaoContato;
  hoje: string;
  levantado?: boolean;
}) {
  const base = use(BaseLead);
  const router = useRouter();
  const atrasado =
    c.atrasado ??
    (c.proximoContato &&
      c.proximoContato < hoje &&
      c.etapa !== "fechado" &&
      c.etapa !== "perdido");
  return (
    <div
      // o cartão inteiro abre a ficha (não só o nome); links de dentro continuam funcionando
      onClick={(e) => {
        if (Date.now() - ultimoArraste < 400 || (e.target as HTMLElement).closest("a")) return;
        router.push(hrefLead(base, c.id), { scroll: false });
      }}
      style={fundoDaEtapa(c.etapa)}
      className={`relative cursor-pointer rounded-xl transition-transform ${c.pedidoSite ? "border-2 border-falha ring-2 ring-falha/40" : "border border-contorno/70"} ${
        levantado
          ? "shadow-[6px_6px_0_var(--sombra)]"
          : "hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--sombra)]"
      }`}
    >
      {c.pedidoSite && (
        <span className="absolute -top-1 -right-1 flex size-3" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-falha opacity-75" />
          <span className="relative inline-flex size-3 rounded-full border border-contorno bg-falha" />
        </span>
      )}
      <div className="flex items-start gap-1 px-2 pt-2 pb-2">
        <GripVertical
          aria-hidden
          className="mt-0.5 size-4 shrink-0 text-tinta-suave"
        />
        <div className="min-w-0 flex-1">
          <Link
            href={hrefLead(base, c.id)}
            scroll={false}
            className="flex items-start gap-1.5 leading-snug font-bold break-words hover:underline"
            draggable={false}
          >
            {c.temperatura && (
              <span
                title={`Temperatura: ${c.temperatura}`}
                className={`mt-1.5 size-2.5 shrink-0 rounded-full border border-contorno ${COR_TEMPERATURA[c.temperatura]}`}
              />
            )}
            <span className="min-w-0 break-words">{c.empresa}</span>
          </Link>
          <p className="truncate text-xs text-tinta-suave">
            {[c.responsavel, c.cidade].filter(Boolean).join(", ") ||
              "Sem responsável"}
          </p>
          {c.pedidoSite && (
            <p suppressHydrationWarning className="mt-1 inline-flex rounded-full border border-contorno bg-falha px-1.5 text-xs font-extrabold text-white">
              🔥 Pediu pelo site {haQuanto(new Date(c.pedidoSite))}
            </p>
          )}
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            {c.valorMensalCentavos > 0 && (
              <span className="rounded-full bg-ok/15 px-1.5 leading-5 font-bold text-ok">
                {reais(c.valorMensalCentavos)}/mês
              </span>
            )}
            {c.proximoContato ? (
              <span
                className={`rounded-full px-1.5 font-bold ${atrasado ? "bg-falha/15 text-tinta" : "bg-acao/25"}`}
              >
                {atrasado ? "⏰ Atrasado: " : ""}
                {c.proximoContato.split("-").reverse().slice(0, 2).join("/")}
              </span>
            ) : (
              atrasado && (
                <span className="rounded-full bg-falha/15 px-1.5 font-bold text-tinta">
                  Sem contato
                </span>
              )
            )}
            {c.clinicaId && (
              <Link
                href={`/clinicas/${c.clinicaId}`}
                draggable={false}
                className="inline-flex items-center gap-1 rounded-full bg-secundaria/25 px-1.5 font-bold hover:bg-secundaria/50"
              >
                Cliente: {c.situacaoClinica ?? "apagada"}
              </Link>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
