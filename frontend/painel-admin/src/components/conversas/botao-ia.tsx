"use client";

import { useActionState, useContext, useState } from "react";
import { PerguntaNaLinha } from "../pergunta-na-linha";
import { SomenteLeitura, type Resultado } from "../formulario";

/**
 * Botão de ligar/desligar a IA (item B da lista A–L): tem cara de botão (contorno, sombra,
 * "levanta" no mouse e "afunda" no clique), mostra o estado com um interruptor colorido e diz
 * o que acontece ao clicar ("clique para desligar" / "clique para ligar"). Ligar pede
 * confirmação quando `confirmarAoLigar` vem (a IA passa a responder no WhatsApp).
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
  const pequeno = tamanho === "pequeno";
  const somenteLeitura = useContext(SomenteLeitura);
  const [perguntando, setPerguntando] = useState(false);
  const pergunta = ligada ? confirmarAoDesligar : confirmarAoLigar;
  return (
    <form
      action={enviar}
      className="inline-flex flex-col items-start gap-1"
      onSubmit={(e) => {
        // pergunta na própria tela (sem janela do navegador)
        if (pergunta && !perguntando) {
          e.preventDefault();
          return setPerguntando(true);
        }
        setPerguntando(false);
      }}
    >
      <button
        type="submit"
        role="switch"
        aria-checked={ligada}
        disabled={enviando || somenteLeitura}
        title={ligada ? `${rotulo}: ligada. Clique para desligar.` : `${rotulo}: desligada. Clique para ligar.`}
        className={`botao cursor-pointer ${pequeno ? "gap-2 px-2.5 py-1 text-xs" : "gap-2.5 px-3.5 py-1.5 text-sm"} ${
          ligada ? "bg-ok/25 text-tinta hover:bg-ok/40" : "bg-superficie text-tinta hover:bg-superficie-2"
        }`}
      >
        {/* interruptor: trilho + bolinha (verde e à direita = ligada) */}
        <span
          aria-hidden
          className={`relative inline-block shrink-0 rounded-full border-2 border-contorno transition-colors ${
            pequeno ? "h-4 w-7" : "h-5 w-9"
          } ${ligada ? "bg-ok" : "bg-superficie-2"}`}
        >
          <span
            className={`absolute top-1/2 -translate-y-1/2 rounded-full border-2 border-contorno bg-white transition-all ${
              pequeno ? "size-3" : "size-3.5"
            } ${ligada ? (pequeno ? "left-[calc(100%-0.8rem)]" : "left-[calc(100%-0.95rem)]") : "left-0.5"}`}
          />
        </span>
        <span className="text-left leading-tight">
          <span className="block font-extrabold">{rotulo}</span>
          <span className="block text-[0.8em] font-semibold text-tinta-suave">
            {enviando ? "Trocando…" : ligada ? "Ligada · clique para desligar" : "Desligada · clique para ligar"}
          </span>
        </span>
      </button>
      {perguntando && pergunta && (
        <PerguntaNaLinha
          pergunta={pergunta}
          aoCancelar={() => setPerguntando(false)}
          sim={
            <button type="submit" disabled={enviando} className="botao botao-primario px-3 py-1 text-sm">
              Sim, {ligada ? "desligar" : "ligar"}
            </button>
          }
        />
      )}
      {r?.erro && <span className="max-w-xs text-xs font-semibold text-falha">{r.erro}</span>}
    </form>
  );
}
