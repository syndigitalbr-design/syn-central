"use client";

import { useEffect, useRef, useState } from "react";
import { FlaskConical, RotateCcw, Send } from "lucide-react";
import { BotaoModal } from "@/components/modal";
import { acaoEnviarTeste, acaoLerTeste, acaoRecomecarTestePortal, type EstadoTeste } from "./teste-acoes";

/**
 * Conversas → "🧪 Testar a minha IA" (10/12/2026): o cliente escreve como um paciente e vê a IA dele
 * responder, no mesmo jeito do WhatsApp (pensando, digitando, mensagens em partes). Só teste.
 */
export function TestarIa() {
  return (
    <BotaoModal
      rotulo={
        <>
          <FlaskConical aria-hidden className="size-4" /> Testar a minha IA
        </>
      }
      titulo="🧪 Testar a minha IA"
      cheioNoCelular
      className="inline-flex items-center gap-2 rounded-lg border border-linha bg-superficie px-3 py-1.5 text-[13px] font-semibold text-tinta hover:bg-realce"
    >
      <Chat />
    </BotaoModal>
  );
}

const hora = (em: string) => new Date(em).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

function Chat() {
  const [e, setE] = useState<EstadoTeste>({ falas: [], situacao: null });
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  // enquanto a IA trabalha, confere a cada 1,2 s; parada, a cada 5 s
  useEffect(() => {
    let vivo = true;
    let t: ReturnType<typeof setTimeout>;
    const ler = async () => {
      const novo = await acaoLerTeste().catch(() => null);
      if (!vivo) return;
      if (novo) setE(novo);
      t = setTimeout(ler, novo?.situacao ? 1200 : 5000);
    };
    void ler();
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, []);
  useEffect(() => {
    fim.current?.scrollIntoView({ block: "end" });
  }, [e.falas.length, e.situacao]);

  async function enviar() {
    const msg = texto.trim();
    if (!msg) return;
    setEnviando(true);
    setErro(null);
    const r = await acaoEnviarTeste(msg);
    setEnviando(false);
    if (r.erro) return setErro(r.erro);
    setTexto("");
    setE(await acaoLerTeste());
  }

  const status = e.situacao === "digitando" ? "digitando…" : e.situacao === "pensando" ? "pensando…" : e.situacao === "esperando" ? "lendo…" : null;
  return (
    <div className="space-y-3 text-sm max-sm:flex max-sm:min-h-0 max-sm:flex-1 max-sm:flex-col max-sm:space-y-2">
      <p className="text-tinta-suave max-sm:text-xs">
        Escreva como se fosse um cliente seu. A IA responde do mesmo jeito que no WhatsApp, com o que a SYN configurou para você. É só um teste: <b>nada vai para o WhatsApp</b> e nenhum horário é marcado de verdade.
      </p>
      <div className="flex h-[52dvh] flex-col overflow-hidden rounded-2xl border-2 border-contorno bg-[#0b141a] max-sm:h-auto max-sm:min-h-0 max-sm:flex-1">
        <div className="flex items-center gap-2 border-b border-white/10 bg-[#202c33] px-3 py-2 text-white">
          <span className="grid size-8 place-items-center rounded-full bg-[#00a884] font-extrabold">IA</span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold leading-tight">Sua IA</span>
            <span className="block text-xs text-[#8696a0]">{status ?? "teste"}</span>
          </span>
          <button
            type="button"
            title="Recomeçar a conversa de teste"
            onClick={async () => {
              await acaoRecomecarTestePortal();
              setE({ falas: [], situacao: null });
            }}
            className="grid size-8 place-items-center rounded-full hover:bg-white/10"
          >
            <RotateCcw aria-hidden className="size-4" />
          </button>
        </div>
        <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
          {e.falas.length === 0 && <p className="mx-auto mt-6 max-w-xs rounded-lg bg-[#182229] px-3 py-2 text-center text-xs text-[#8696a0]">Mande um &quot;Oi&quot; ou uma pergunta que seus clientes costumam fazer.</p>}
          {e.falas.map((f, i) =>
            f.sistema ? (
              <p key={i} className="mx-auto my-2 max-w-xs rounded-lg bg-[#182229] px-3 py-1.5 text-center text-xs text-[#ffd279]">
                {f.texto}
              </p>
            ) : (
            <div key={i} className={`flex ${f.de === "cliente" ? "justify-end" : "justify-start"}`}>
              <p className={`max-w-[80%] whitespace-pre-wrap rounded-lg px-2.5 py-1.5 text-[14px] leading-snug text-[#e9edef] ${f.erro ? "bg-[#b4403a]" : f.de === "cliente" ? "bg-[#005c4b]" : "bg-[#202c33]"}`}>
                {f.texto}
                <span className="ml-2 inline-block translate-y-0.5 text-[10px] text-[#8696a0]">{hora(f.em)}</span>
              </p>
            </div>
            ),
          )}
          {status && (
            <div className="flex justify-start">
              <p className="rounded-lg bg-[#202c33] px-3 py-1.5 text-xs italic text-[#8696a0]">{status}</p>
            </div>
          )}
          <div ref={fim} />
        </div>
        <form
          className="flex items-end gap-2 bg-[#202c33] p-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            void enviar();
          }}
        >
          <textarea
            value={texto}
            onChange={(ev) => setTexto(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" && !ev.shiftKey) {
                ev.preventDefault();
                void enviar();
              }
            }}
            rows={1}
            maxLength={1000}
            placeholder="Mensagem"
            aria-label="Mensagem de teste"
            className="max-h-28 min-h-10 flex-1 resize-none rounded-lg bg-[#2a3942] px-3 py-2 text-[16px] text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none"
          />
          <button type="submit" disabled={enviando || !texto.trim()} aria-label="Enviar" className="grid size-10 place-items-center rounded-full bg-[#00a884] text-white disabled:opacity-50">
            <Send aria-hidden className="size-4" />
          </button>
        </form>
      </div>
      {erro && <p className="rounded-xl bg-[#b4403a] px-3 py-2 font-bold text-white">{erro}</p>}
    </div>
  );
}
