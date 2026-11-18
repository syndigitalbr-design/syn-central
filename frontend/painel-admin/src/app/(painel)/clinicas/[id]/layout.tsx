import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Abas } from "@/components/abas";
import { Sinal } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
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
  const iniciais = c.nome
    .replace(/^(clínica|clinica|estética|estetica)\s+/i, "")
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p))
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");


  return (
    <>
      <section className="cartao relative mb-3 overflow-hidden">
        {/* faixa de cor da clínica */}
        <div className="absolute inset-y-0 left-0 w-2 bg-[linear-gradient(var(--acao),var(--secundaria))]" aria-hidden />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 pr-4 pl-5">
          <Link href="/clinicas" className="grid size-9 place-items-center rounded-full text-tinta-suave hover:bg-superficie-2 hover:text-tinta" title="Voltar para clínicas">
            <ArrowLeft aria-hidden className="size-5" strokeWidth={2.5} />
          </Link>
          <span className="grid size-12 shrink-0 -rotate-3 sm:size-14 place-items-center rounded-2xl border-2 border-contorno bg-acao font-titulo text-2xl font-extrabold text-[#211d3a] shadow-[3px_3px_0_var(--sombra)]">
            {iniciais || "C"}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold sm:text-2xl">{c.nome}</h1>
            <p className="flex flex-wrap items-center gap-2 text-sm text-tinta-suave">
              {nomeNicho(c.nicho)}
              <span className={`rounded-full border-2 border-contorno px-2 text-xs font-bold text-[#211d3a] ${COR_STATUS[c.status]}`}>
                {nomeStatus(c.status)}
              </span>
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-x-4 gap-y-1 lg:w-auto">
            <Sinal estado={estadoWa} rotulo={`WhatsApp: ${textoWa.toLowerCase()}`} />
            <Sinal estado={c.telegram.chatId ? "ok" : "apagado"} rotulo={c.telegram.chatId ? "Telegram ligado" : "Sem Telegram"} />
            <Sinal estado={c.ia.ligada ? "ok" : "apagado"} rotulo={c.ia.ligada ? "IA ligada" : "IA desligada"} />
          </div>
        </div>
      </section>
      <Abas base={`/clinicas/${id}`} itens={ABAS} />
      {children}
    </>
  );
}
