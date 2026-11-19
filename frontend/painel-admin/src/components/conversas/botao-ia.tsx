"use client";

import { useActionState } from "react";
import { Bot, BotOff } from "lucide-react";
import type { Resultado } from "../formulario";

/**
 * Interruptor compacto da IA: mostra o estado (ligada/desligada) e troca com um clique.
 * Ligar pede confirmação quando `confirmarAoLigar` vem (a IA passa a responder no WhatsApp).
 */
export function BotaoIa({
  ligada,
  acao,
  rotulo,
  confirmarAoLigar,
  confirmarAoDesligar,
  tamanho = "normal",
}: {
  ligada: boolean;
  acao: (estado: Resultado, form: FormData) => Promise<Resultado>;
  rotulo: string;
  confirmarAoLigar?: string;
  confirmarAoDesligar?: string;
  tamanho?: "normal" | "pequeno";
}) {
  const [r, enviar, enviando] = useActionState(acao, null);
  const Icone = ligada ? Bot : BotOff;
  const pequeno = tamanho === "pequeno";
  return (
    <form
      action={enviar}
      className="inline-flex flex-col items-start gap-1"
      onSubmit={(e) => {
        const pergunta = ligada ? confirmarAoDesligar : confirmarAoLigar;
        if (pergunta && !window.confirm(pergunta)) e.preventDefault();
      }}
    >
      <button
        type="submit"
        disabled={enviando}
        aria-pressed={ligada}
        title={ligada ? `${rotulo}: ligada. Clique para desligar.` : `${rotulo}: desligada. Clique para ligar.`}
        className={`inline-flex items-center gap-1.5 rounded-full border-2 border-contorno font-extrabold shadow-[2px_2px_0_var(--sombra)] transition-transform hover:-translate-y-0.5 disabled:opacity-60 ${
          pequeno ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-sm"
        } ${ligada ? "bg-ok text-[#211d3a]" : "bg-superficie-2 text-tinta"}`}
      >
        <Icone aria-hidden className={pequeno ? "size-3.5" : "size-4"} strokeWidth={2.75} />
        {enviando ? "Trocando…" : `${rotulo}: ${ligada ? "ligada" : "desligada"}`}
      </button>
      {r?.erro && <span className="max-w-xs text-xs font-semibold text-falha">{r.erro}</span>}
    </form>
  );
}
