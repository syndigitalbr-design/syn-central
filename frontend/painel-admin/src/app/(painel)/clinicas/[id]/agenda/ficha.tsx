"use client";

import { useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Copy, Send, Undo2 } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { acaoEnviarFichaAgenda, acaoRecolherFichaAgenda } from "./acoes";

const dataHora = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";

/**
 * FICHA DA AGENDA (10/12/2026, pedido do Matheus): em vez de copiar e colar no WhatsApp, a ficha
 * vira um formulário no painel do cliente (Formulários → Ficha da agenda). Aqui: enviar, ver se
 * respondeu e ler as respostas para preencher o "Configurar" lá embaixo.
 */
export function FichaAgenda({
  clinicaId,
  status,
  enviadoEm,
  respondidoEm,
  respondidoPor,
  feitas,
  total,
  respostas,
  textoWhatsapp,
}: {
  clinicaId: string;
  status: "rascunho" | "enviado" | "respondido" | null;
  enviadoEm?: string;
  respondidoEm?: string;
  respondidoPor?: string;
  feitas: number;
  total: number;
  respostas: string;
  textoWhatsapp: string;
}) {
  const router = useRouter();
  const somenteLeitura = useContext(SomenteLeitura);
  const [ocupado, comecar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<"respostas" | "whatsapp" | null>(null);
  const fazer = (fn: () => Promise<string | null>) =>
    comecar(async () => {
      const e = await fn();
      setErro(e);
      if (!e) router.refresh();
    });
  const copiar = async (texto: string, qual: "respostas" | "whatsapp") => {
    await navigator.clipboard.writeText(texto);
    setCopiado(qual);
    setTimeout(() => setCopiado(null), 2500);
  };
  const noPainel = status === "enviado" || status === "respondido";

  return (
    <div
      className={`mt-3 rounded-xl border-2 p-3 ${status === "respondido" ? "border-ok bg-ok/10" : status === "enviado" ? "border-[#b4403a] bg-[#b4403a]/10" : "border-dashed border-contorno"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <p className="flex items-center gap-2 font-bold">
            <ClipboardList aria-hidden className="size-5" /> Ficha da agenda
          </p>
          <p className="text-sm text-tinta-suave">
            {status === "respondido"
              ? `✓ Respondida por ${respondidoPor ?? "o cliente"} em ${dataHora(respondidoEm)} (${feitas} de ${total} perguntas). Use as respostas para preencher o "Configurar" lá embaixo.`
              : status === "enviado"
                ? `No painel do cliente desde ${dataHora(enviadoEm)}, esperando ele responder (${feitas} de ${total} respondidas até agora).`
                : "Mande a ficha para o painel do cliente: ele responde lá (horários, serviços, quem atende, regras) e as respostas aparecem aqui."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!noPainel && (
            <button type="button" className="botao" disabled={ocupado || somenteLeitura} onClick={() => fazer(() => acaoEnviarFichaAgenda(clinicaId))}>
              <Send aria-hidden className="size-4" /> {ocupado ? "Enviando…" : "Enviar ficha ao painel do cliente"}
            </button>
          )}
          {noPainel && (
            <button
              type="button"
              className="botao botao-secundario"
              disabled={ocupado || somenteLeitura}
              onClick={() => confirm("Tirar a ficha do painel do cliente? As respostas ficam guardadas.") && fazer(() => acaoRecolherFichaAgenda(clinicaId))}
            >
              <Undo2 aria-hidden className="size-4" /> Tirar do painel
            </button>
          )}
          <button type="button" className="botao botao-secundario" onClick={() => copiar(textoWhatsapp, "whatsapp")} title="O jeito antigo: copiar as perguntas e colar no WhatsApp">
            <Copy aria-hidden className="size-4" /> {copiado === "whatsapp" ? "Copiado!" : "Copiar para WhatsApp"}
          </button>
        </div>
      </div>
      {erro && <p className="mt-2 text-sm font-bold text-falha">{erro}</p>}
      {feitas > 0 && (
        <details className="mt-2" open={status === "respondido"}>
          <summary className="cursor-pointer text-sm font-bold">Ver as respostas</summary>
          <pre className="mt-2 max-h-96 overflow-y-auto rounded-xl bg-superficie p-3 font-sans text-sm whitespace-pre-wrap">{respostas}</pre>
          <button type="button" className="pilula mt-2 text-xs" onClick={() => copiar(respostas, "respostas")}>
            <Copy aria-hidden className="size-3.5" /> {copiado === "respostas" ? "Copiado!" : "Copiar respostas"}
          </button>
        </details>
      )}
    </div>
  );
}
