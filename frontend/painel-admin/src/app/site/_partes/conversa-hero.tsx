"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Bot, Check, CheckCheck, Clock3, EllipsisVertical, Phone, Video } from "lucide-react";
import { FotoPerfil } from "./foto-perfil";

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
      "Anotado! Me passa o seu nome e o endereço, que eu confirmo quanto ficou com a taxa e o tempo de entrega.",
    hora: "23:13",
  },
];
/** Quando cada mensagem aparece (ms) e quando a IA está "digitando" antes da sua. */
const TEMPOS = [500, 3100, 4300, 6900];
const DIGITANDO = [null, 1100, null, 4900];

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
        {/* o celular: WhatsApp escuro, igual ao da simulação */}
        <div className="rounded-[34px] bg-[#0b0d0e] p-2.5 shadow-[0_40px_80px_-40px_rgb(11_20_26/0.8)]">
          <div className="overflow-hidden rounded-[26px] bg-[#0b141a]">
            {/* topo da conversa */}
            <div className="flex items-center gap-2 bg-[#202c33] px-2.5 py-2 text-[#e9edef]">
              <ArrowLeft className="size-5 shrink-0 text-[#aebac1]" aria-hidden />
              <FotoPerfil id="pizzaria" />
              <div className="min-w-0 flex-1 pl-1">
                <p className="truncate text-[15.5px] leading-tight font-medium">
                  Pizzaria Bella Massa
                </p>
                <p
                  className={`text-[12px] leading-tight transition-colors ${digitando !== null ? "text-[#00a884]" : "text-[#8696a0]"}`}
                >
                  {digitando !== null ? "digitando…" : "online"}
                </p>
              </div>
              <Video className="size-5 shrink-0 text-[#aebac1]" aria-hidden />
              <Phone className="ml-2 size-[18px] shrink-0 text-[#aebac1]" aria-hidden />
              <EllipsisVertical className="ml-1 size-5 shrink-0 text-[#aebac1]" aria-hidden />
            </div>

            {/* mensagens */}
            <ol className="wa-fundo space-y-2 px-3.5 py-4" aria-live="off">
              <li className="mx-auto mb-1 w-fit rounded-lg bg-[#182229] px-3 py-1 text-[11.5px] font-medium text-[#8696a0]">
                HOJE
              </li>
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
                          data-lado="ela"
                          className="wa-bolha digitando absolute top-0 left-0 inline-flex gap-1 rounded-lg rounded-tl-none bg-[#202c33] px-3.5 py-3"
                          aria-hidden
                        >
                          <span className="size-1.5 rounded-full bg-[#8696a0]" />
                          <span className="size-1.5 rounded-full bg-[#8696a0]" />
                          <span className="size-1.5 rounded-full bg-[#8696a0]" />
                        </span>
                      )}
                      <div
                        data-lado={ia ? "ela" : "eu"}
                        className={`wa-bolha relative rounded-lg px-2.5 pt-1.5 pb-1 text-[14.5px] leading-snug text-[#e9edef] shadow-[0_1px_0.5px_rgb(11_20_26/0.13)] transition-[opacity,transform] duration-300 ${
                          ia ? "rounded-tl-none bg-[#202c33]" : "rounded-tr-none bg-[#005c4b]"
                        } ${mostrar ? "opacity-100" : "translate-y-1.5 opacity-0"}`}
                      >
                        {ia && (
                          <span className="mb-0.5 flex items-center gap-1 text-[11.5px] font-semibold text-[#53bdeb]">
                            <Bot className="size-3.5" strokeWidth={2.2} />{" "}
                            Respondido pela IA
                          </span>
                        )}
                        {m.texto}
                        <span
                          className={`float-right mt-1.5 ml-2 flex items-center gap-0.5 text-[10.5px] ${ia ? "text-[#8696a0]" : "text-[#ffffff99]"}`}
                        >
                          {m.hora}
                          {!ia && (
                            <CheckCheck className="size-3.5 text-[#53bdeb]" strokeWidth={2.2} />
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
        <div className="absolute -top-16 right-3 hidden items-center gap-2 rounded-xl border border-site-linha bg-white px-3.5 py-2.5 shadow-[0_14px_30px_-18px_rgb(23_28_51/0.4)] sm:flex lg:-right-6">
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
