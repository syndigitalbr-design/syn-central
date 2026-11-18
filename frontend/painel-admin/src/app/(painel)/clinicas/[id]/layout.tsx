import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Abas } from "@/components/abas";
import { Sinal } from "@/components/ui";
import { db } from "@/db";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { intervaloMes, mesDe } from "@/lib/financeiro";
import { reais } from "@/lib/formato";
import { metricasClinica } from "@/lib/metricas";
import { nomeNicho, nomeStatus, sinalWhatsapp } from "@/lib/rotulos";

const ABAS: [string, string][] = [
  ["", "Visão geral"],
  ["whatsapp", "WhatsApp"],
  ["telegram", "Telegram"],
  ["ia", "IA"],
  ["regras", "Regras"],
  ["conversas", "Conversas"],
  ["numeros", "Números"],
];

const COR_STATUS: Record<string, string> = {
  ativa: "bg-secundaria",
  implantacao: "bg-acao",
  pausada: "bg-apagado",
};

/** Cada clínica tem o próprio "cartão de visita" no topo, diferente das outras telas. */
export default async function LayoutClinica({ children, params }: LayoutProps<"/clinicas/[id]">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const [estadoWa, textoWa] = sinalWhatsapp[c.whatsapp.status];
  const [de, ate] = intervaloMes(mesDe(new Date()));
  const m = await metricasClinica(await db(), id, de, ate);
  const iniciais = c.nome
    .replace(/^(clínica|clinica|estética|estetica)\s+/i, "")
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p))
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");

  const numeros: [string, string][] = [
    ["Mensalidade", reais(c.mensalidadeCentavos)],
    ["Mensagens no mês", m.recebidas.toLocaleString("pt-BR")],
    ["Agendamentos no mês", m.agendamentos.toLocaleString("pt-BR")],
    ["IA no mês", reais(c.ia.gastoMesCentavos)],
  ];

  return (
    <>
      <section className="cartao relative mb-3 overflow-hidden">
        {/* faixa de cor da clínica */}
        <div className="absolute inset-y-0 left-0 w-2 bg-[linear-gradient(var(--acao),var(--secundaria))]" aria-hidden />
        <div className="flex flex-wrap items-center gap-4 py-3 pr-4 pl-6">
          <Link href="/clinicas" className="grid size-9 place-items-center rounded-full text-tinta-suave hover:bg-superficie-2 hover:text-tinta" title="Voltar para clínicas">
            <ArrowLeft aria-hidden className="size-5" strokeWidth={2.5} />
          </Link>
          <span className="grid size-14 shrink-0 -rotate-3 place-items-center rounded-2xl border-2 border-contorno bg-acao font-titulo text-2xl font-extrabold text-[#211d3a] shadow-[3px_3px_0_var(--sombra)]">
            {iniciais || "C"}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-extrabold">{c.nome}</h1>
            <p className="flex flex-wrap items-center gap-2 text-sm text-tinta-suave">
              {nomeNicho(c.nicho)}
              <span className={`rounded-full border-2 border-contorno px-2 text-xs font-bold text-[#211d3a] ${COR_STATUS[c.status]}`}>
                {nomeStatus(c.status)}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Sinal estado={estadoWa} rotulo={`WhatsApp: ${textoWa.toLowerCase()}`} />
            <Sinal estado={c.telegram.chatId ? "ok" : "apagado"} rotulo={c.telegram.chatId ? "Telegram ligado" : "Sem Telegram"} />
            <Sinal estado={c.ia.ligada ? "ok" : "apagado"} rotulo={c.ia.ligada ? "IA ligada" : "IA desligada"} />
          </div>
        </div>
        <dl className="grid grid-cols-2 border-t-2 border-dashed border-linha sm:grid-cols-4">
          {numeros.map(([rotulo, valor], i) => (
            <div key={rotulo} className={`px-6 py-2 ${i > 0 ? "sm:border-l-2 sm:border-dashed sm:border-linha" : ""}`}>
              <dt className="text-xs font-bold text-tinta-suave">{rotulo}</dt>
              <dd className="font-titulo text-lg font-extrabold tabular-nums">{valor}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Abas base={`/clinicas/${id}`} itens={ABAS} />
      {children}
    </>
  );
}
