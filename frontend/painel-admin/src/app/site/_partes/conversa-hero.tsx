"use client";

import { useEffect, useState } from "react";
import { Bot, Check, CheckCheck, Clock3 } from "lucide-react";

/**
 * A conversa do topo (exemplo ilustrativo): um cliente escreve à noite e a IA responde na hora.
 * Todas as mensagens já ocupam o seu espaço desde o começo (nada pula na tela); elas só aparecem
 * uma depois da outra, uma vez. Quem pediu menos movimento vê a conversa inteira parada.
 */
const MENSAGENS: { de: "cliente" | "ia"; texto: string; hora: string }[] = [
  {
    de: "cliente",
    texto: "Boa noite! Ainda dá tempo de pedir?",
    hora: "23:12",
  },
  {
    de: "ia",
    texto:
      "Boa noite! Dá sim, recebemos pedidos até as 23h30. O que vai ser hoje?",
    hora: "23:12",
  },
  {
    de: "cliente",
    texto: "Uma grande de calabresa, para entrega",
    hora: "23:13",
  },
  {
    de: "ia",
    texto:
      "Anotado! Me passa o endereço que eu confirmo a taxa e o tempo de entrega.",
    hora: "23:13",
  },
];
/** Quando cada mensagem aparece (ms) e quando a IA está "digitando" antes da sua. */
const TEMPOS = [500, 2100, 3300, 4900];
const DIGITANDO = [null, 1100, null, 3900];

export function ConversaHero() {
  const [visiveis, setVisiveis] = useState(0);
  const [digitando, setDigitando] = useState<number | null>(null);

  useEffect(() => {
    const relogios: ReturnType<typeof setTimeout>[] = [];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      relogios.push(setTimeout(() => setVisiveis(MENSAGENS.length), 0));
      return () => relogios.forEach(clearTimeout);
    }
    MENSAGENS.forEach((_, i) => {
      const d = DIGITANDO[i];
      if (d !== null) relogios.push(setTimeout(() => setDigitando(i), d));
      relogios.push(
        setTimeout(() => {
          setDigitando(null);
          setVisiveis(i + 1);
        }, TEMPOS[i]),
      );
    });
    return () => relogios.forEach(clearTimeout);
  }, []);

  return (
    <figure
      className="relative mx-auto w-full max-w-105"
      aria-label="Exemplo ilustrativo de uma conversa no WhatsApp atendida pela IA da SYN"
    >
      <div className="relative">
        <div className="sombra-corte">
          <div className="corte relative overflow-hidden rounded-[22px] bg-white [--corte:28px]">
            {/* topo da conversa */}
            <div className="flex items-center gap-3 border-b border-site-linha bg-white px-5 py-4">
              <span
                aria-hidden
                className="grid size-10 place-items-center rounded-full bg-[#fff1e6] text-[13px] font-bold text-[#c2410c]"
              >
                BM
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-site-marinho">
                  Pizzaria Bella Massa
                </p>
                <p className="flex items-center gap-1.5 text-[12.5px] text-site-whats">
                  <span className="size-1.5 rounded-full bg-site-whats" />{" "}
                  online agora
                </p>
              </div>
            </div>

            {/* mensagens */}
            <ol
              className="fundo-conversa space-y-2.5 px-4 py-5 sm:px-5"
              aria-live="off"
            >
              {MENSAGENS.map((m, i) => {
                const mostrar = i < visiveis;
                const ia = m.de === "ia";
                return (
                  <li
                    key={i}
                    className={`flex ${ia ? "justify-start" : "justify-end"}`}
                  >
                    <div className="relative max-w-[84%]">
                      {/* "digitando…" aparece no lugar da bolha, antes dela */}
                      {digitando === i && (
                        <span
                          className="digitando absolute top-0 left-0 inline-flex gap-1 rounded-2xl rounded-tl-md bg-white px-3.5 py-3 shadow-sm"
                          aria-hidden
                        >
                          <span className="size-1.5 rounded-full bg-site-texto" />
                          <span className="size-1.5 rounded-full bg-site-texto" />
                          <span className="size-1.5 rounded-full bg-site-texto" />
                        </span>
                      )}
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-snug shadow-[0_1px_1px_rgb(23_28_51/0.06)] transition-[opacity,transform] duration-300 ${
                          ia
                            ? "rounded-tl-md bg-white text-site-marinho"
                            : "rounded-tr-md bg-[#d9fdd3] text-[#14261b]"
                        } ${mostrar ? "opacity-100" : "translate-y-1.5 opacity-0"}`}
                      >
                        {ia && (
                          <span className="mb-1 flex items-center gap-1 text-[11.5px] font-semibold text-site-azul">
                            <Bot className="size-3.5" strokeWidth={2.2} />{" "}
                            Respondido pela IA
                          </span>
                        )}
                        {m.texto}
                        <span className="mt-1 flex items-center justify-end gap-1 text-[11px] text-site-texto/80">
                          {m.hora}
                          {!ia && (
                            <CheckCheck
                              className="size-3.5 text-[#53bdeb]"
                              strokeWidth={2.2}
                            />
                          )}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        {/* selos ao redor: o que a cena mostra */}
        <div className="absolute -bottom-5 left-4 flex items-center gap-2 rounded-xl border border-site-linha bg-white px-3.5 py-2.5 shadow-[0_14px_30px_-18px_rgb(23_28_51/0.4)] sm:-left-8">
          <span className="grid size-7 place-items-center rounded-lg bg-site-azul-claro text-site-azul">
            <Clock3 className="size-4" strokeWidth={2.2} />
          </span>
          <span className="text-[13px] font-semibold text-site-marinho">
            Atendimento 24 horas
          </span>
        </div>
        <div className="absolute -top-4 right-3 hidden items-center gap-2 rounded-xl border border-site-linha bg-white px-3.5 py-2.5 shadow-[0_14px_30px_-18px_rgb(23_28_51/0.4)] sm:flex lg:-right-6">
          <span className="grid size-7 place-items-center rounded-lg bg-[#e8f8ee] text-site-whats">
            <Check className="size-4" strokeWidth={2.4} />
          </span>
          <span className="text-[13px] font-semibold text-site-marinho">
            Resposta na hora
          </span>
        </div>
      </div>

      <figcaption className="mt-10 text-center text-[12.5px] text-site-texto">
        Exemplo ilustrativo de conversa.
      </figcaption>
    </figure>
  );
}
