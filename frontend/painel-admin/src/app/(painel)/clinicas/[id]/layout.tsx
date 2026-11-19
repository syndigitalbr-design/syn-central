import Link from "next/link";
import { after } from "next/server";
import { FotoClinica } from "@/components/foto-clinica";
import { telefone } from "@/lib/formato";
import { ArrowLeft } from "lucide-react";
import { Abas } from "@/components/abas";
import { Sinal } from "@/components/ui";
import { clinicaDaRota } from "@/lib/clinica-da-rota";
import { nomeNicho, nomeStatus, sinalModo, sinalWhatsapp } from "@/lib/rotulos";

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
  // foto do WhatsApp: se tiver mais de 6 h, busca de novo depois de mostrar a tela
  if (c.whatsapp.status === "conectado") {
    after(async () => {
      try {
        const { db } = await import("@/db");
        const { evolution } = await import("@/lib/integracoes/evolution");
        const { atualizarPerfilWhatsapp } = await import("@/lib/whatsapp");
        await atualizarPerfilWhatsapp(await db(), await evolution(), id, { seVencida: true });
      } catch (e) {
        console.error("[foto whatsapp]", e instanceof Error ? e.message : e);
      }
    });
  }


  return (
    <>
      <section className="cartao relative mb-3 overflow-hidden">
        {/* faixa de cor da clínica */}
        <div className="absolute inset-y-0 left-0 w-2 bg-[linear-gradient(var(--acao),var(--secundaria))]" aria-hidden />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 pr-4 pl-5">
          <Link href="/clinicas" className="grid size-9 place-items-center rounded-full text-tinta-suave hover:bg-superficie-2 hover:text-tinta" title="Voltar para clínicas">
            <ArrowLeft aria-hidden className="size-5" strokeWidth={2.5} />
          </Link>
          <FotoClinica nome={c.nome} foto={c.whatsapp.foto} tamanho="size-12 sm:size-14" texto="text-2xl" inclinada />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold sm:text-2xl">{c.nome}</h1>
            <p className="flex flex-wrap items-center gap-2 text-sm text-tinta-suave">
              {nomeNicho(c.nicho)}
              {c.whatsapp.numero && <span className="tabular-nums">{telefone(c.whatsapp.numero)}</span>}
              <span className={`rounded-full border-2 border-contorno px-2 text-xs font-bold text-[#211d3a] ${COR_STATUS[c.status]}`}>
                {nomeStatus(c.status)}
              </span>
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-x-4 gap-y-1 lg:w-auto">
            <Sinal estado={estadoWa} rotulo={`WhatsApp: ${textoWa.toLowerCase()}`} />
            <Sinal estado={c.telegram.chatId ? "ok" : "apagado"} rotulo={c.telegram.chatId ? "Telegram ligado" : "Sem Telegram"} />
            <Sinal estado={sinalModo[c.ia.modoResposta][0]} rotulo={sinalModo[c.ia.modoResposta][1]} />
          </div>
        </div>
      </section>
      <Abas base={`/clinicas/${id}`} itens={ABAS} />
      {children}
    </>
  );
}
