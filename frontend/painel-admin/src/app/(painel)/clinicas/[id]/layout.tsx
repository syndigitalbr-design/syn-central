import Link from "next/link";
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

export default async function LayoutClinica({ children, params }: LayoutProps<"/clinicas/[id]">) {
  const { id } = await params;
  const c = await clinicaDaRota(id);
  const [estadoWa, textoWa] = sinalWhatsapp[c.whatsapp.status];
  return (
    <>
      <Link href="/clinicas" className="text-sm text-tinta-suave hover:text-tinta">
        Voltar para clínicas
      </Link>
      <div className="mt-2 mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight">{c.nome}</h1>
          <p className="mt-1 text-tinta-suave">
            {nomeNicho(c.nicho)}, {nomeStatus(c.status).toLowerCase()}
          </p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          <Sinal estado={estadoWa} rotulo={`WhatsApp: ${textoWa.toLowerCase()}`} />
          <Sinal estado={c.telegram.chatId ? "ok" : "apagado"} rotulo={c.telegram.chatId ? "Telegram ligado" : "Sem Telegram"} />
          <Sinal estado={c.ia.ligada ? "ok" : "apagado"} rotulo={c.ia.ligada ? "IA ligada" : "IA desligada"} />
        </div>
      </div>
      <Abas base={`/clinicas/${id}`} itens={ABAS} />
      {children}
    </>
  );
}
