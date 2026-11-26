"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, RotateCcw } from "lucide-react";
import { DEMONSTRACAO } from "@/lib/site/conteudo";

type Mensagem = { de: "cliente" | "ia"; texto: string };

/**
 * Demonstração (SIMULAÇÃO): o visitante escolhe um tipo de negócio e toca nas perguntas; as
 * respostas são as pré-programadas em lib/site/conteudo.ts. Não fala com nenhum serviço de verdade.
 */
export function Demonstracao() {
  const [cenarioId, setCenarioId] = useState(DEMONSTRACAO[0].id);
  const cenario =
    DEMONSTRACAO.find((c) => c.id === cenarioId) ?? DEMONSTRACAO[0];
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    { de: "ia", texto: cenario.saudacao },
  ]);
  const [feitas, setFeitas] = useState<string[]>([]);
  const [digitando, setDigitando] = useState(false);
  const lista = useRef<HTMLOListElement>(null);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);

  // rola só a caixa da conversa (nunca a página) até a última mensagem
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [mensagens, digitando]);

  useEffect(
    () => () => void (relogio.current && clearTimeout(relogio.current)),
    [],
  );

  function trocar(id: string) {
    if (relogio.current) clearTimeout(relogio.current);
    const novo = DEMONSTRACAO.find((c) => c.id === id) ?? DEMONSTRACAO[0];
    setCenarioId(id);
    setMensagens([{ de: "ia", texto: novo.saudacao }]);
    setFeitas([]);
    setDigitando(false);
  }

  function perguntar(pergunta: string, resposta: string) {
    if (digitando) return;
    setFeitas((f) => [...f, pergunta]);
    setMensagens((m) => [...m, { de: "cliente", texto: pergunta }]);
    setDigitando(true);
    const espera = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 900;
    relogio.current = setTimeout(() => {
      setDigitando(false);
      setMensagens((m) => [...m, { de: "ia", texto: resposta }]);
    }, espera);
  }

  const restantes = cenario.perguntas.filter(
    (p) => !feitas.includes(p.pergunta),
  );

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[1fr_440px] lg:items-center lg:gap-16">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full border border-[#f5c46b] bg-[#fff8e8] px-3 py-1 text-[13px] font-semibold text-[#8a5a00]">
          Simulação
        </span>
        <h2
          id="titulo-demonstracao"
          className="mt-4 text-[28px] font-semibold text-site-marinho sm:text-[36px] lg:text-[42px]"
        >
          Experimente uma conversa
        </h2>
        <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-site-texto">
          Escolha um tipo de negócio e toque nas perguntas para ver como a IA
          poderia responder. É uma demonstração com respostas de exemplo,
          pré-programadas: nada aqui é enviado para nenhum lugar.
        </p>

        <div
          role="tablist"
          aria-label="Tipo de negócio"
          className="mt-8 inline-flex flex-wrap gap-1 rounded-2xl border border-site-linha bg-site-fundo p-1"
        >
          {DEMONSTRACAO.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === cenarioId}
              aria-controls="conversa-demo"
              onClick={() => trocar(c.id)}
              className={`botao-site min-h-11 rounded-xl px-4 text-[14.5px] font-semibold ${
                c.id === cenarioId
                  ? "bg-white text-site-marinho shadow-[0_2px_8px_-2px_rgb(23_28_51/0.18)]"
                  : "text-site-texto hover:text-site-marinho"
              }`}
            >
              {c.nome}
            </button>
          ))}
        </div>
      </div>

      {/* o "celular" */}
      <div className="sombra-corte w-full">
        <div
          id="conversa-demo"
          role="tabpanel"
          aria-labelledby="titulo-demonstracao"
          className="corte-base w-full overflow-hidden rounded-[22px] bg-white [--corte:26px]"
        >
          <div className="flex items-center gap-3 bg-[#0b6b5d] px-4 py-3.5 text-white">
            <span
              aria-hidden
              className="grid size-9 place-items-center rounded-full bg-white/20 text-[12px] font-bold"
            >
              {cenario.contato
                .split(" ")
                .slice(-2)
                .map((p) => p[0])
                .join("")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">
                {cenario.contato}
              </p>
              <p className="text-[12px] text-white/75">
                {digitando ? "digitando…" : "online"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => trocar(cenario.id)}
              className="grid size-10 place-items-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white"
              aria-label="Recomeçar a conversa"
            >
              <RotateCcw className="size-4.5" />
            </button>
          </div>

          <ol
            ref={lista}
            aria-live="polite"
            className="fundo-conversa h-[340px] space-y-2.5 overflow-y-auto overscroll-contain px-4 py-5"
          >
            {mensagens.map((m, i) => (
              <li
                key={`${cenario.id}-${i}`}
                className={`bolha-entra flex ${m.de === "ia" ? "justify-start" : "justify-end"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-snug shadow-[0_1px_1px_rgb(23_28_51/0.06)] ${
                    m.de === "ia"
                      ? "rounded-tl-md bg-white text-site-marinho"
                      : "rounded-tr-md bg-[#d9fdd3] text-[#14261b]"
                  }`}
                >
                  {m.de === "ia" && (
                    <span className="mb-1 flex items-center gap-1 text-[11.5px] font-semibold text-site-azul">
                      <Bot className="size-3.5" strokeWidth={2.2} /> IA da SYN
                    </span>
                  )}
                  {m.texto}
                </div>
              </li>
            ))}
            {digitando && (
              <li
                className="flex justify-start"
                aria-label="A IA está digitando"
              >
                <span className="digitando inline-flex gap-1 rounded-2xl rounded-tl-md bg-white px-3.5 py-3 shadow-sm">
                  <span className="size-1.5 rounded-full bg-site-texto" />
                  <span className="size-1.5 rounded-full bg-site-texto" />
                  <span className="size-1.5 rounded-full bg-site-texto" />
                </span>
              </li>
            )}
          </ol>

          <div className="border-t border-site-linha bg-white p-4">
            {restantes.length > 0 ? (
              <>
                <p className="mb-2.5 text-[12.5px] font-medium text-site-texto">
                  Toque numa pergunta:
                </p>
                <div className="flex flex-wrap gap-2">
                  {restantes.map((p) => (
                    <button
                      key={p.pergunta}
                      type="button"
                      disabled={digitando}
                      onClick={() => perguntar(p.pergunta, p.resposta)}
                      className="botao-site min-h-10 rounded-full border border-site-azul/30 bg-site-azul-claro px-4 text-left text-[14px] font-medium text-site-azul hover:border-site-azul disabled:opacity-50"
                    >
                      {p.pergunta}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => trocar(cenario.id)}
                className="botao-site flex min-h-10 items-center gap-2 text-[14px] font-semibold text-site-azul"
              >
                <RotateCcw className="size-4" /> Recomeçar a conversa
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
