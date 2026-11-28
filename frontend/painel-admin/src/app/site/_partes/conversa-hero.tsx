"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bot, Camera, Check, CheckCheck, Clock3, EllipsisVertical, Mic, Paperclip, Phone, Video } from "lucide-react";
import { FotoPerfil } from "./foto-perfil";

/**
 * A conversa do topo (exemplo ilustrativo): um cliente escreve à noite e a IA responde na hora.
 * Todas as mensagens já ocupam o seu espaço desde o começo (nada pula na tela); elas só aparecem
 * uma depois da outra, uma vez.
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
  // a conversa toca de novo toda vez que o topo volta para a tela
  const [rodada, setRodada] = useState(0);
  const figura = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = figura.current;
    if (!el) return;
    let fora = false;
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) fora = true;
      else if (fora) {
        fora = false;
        setRodada((r) => r + 1);
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const relogios: ReturnType<typeof setTimeout>[] = [];
    relogios.push(
      setTimeout(() => {
        setVisiveis(0);
        setDigitando(null);
      }, 0),
    );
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
  }, [rodada]);

  return (
    <figure
      ref={figura}
      className="relative mx-auto w-full max-w-105"
      aria-label="Exemplo ilustrativo de uma conversa no WhatsApp atendida pela IA da SYN"
    >
      <div className="relative">
        {/* o celular: WhatsApp escuro, igual ao da simulação */}
        <div className="rounded-[34px] bg-[#0b0d0e] p-2.5 shadow-[0_40px_80px_-40px_rgb(11_20_26/0.8)]">
          <div className="overflow-hidden rounded-[26px] bg-[#0b141a]">
            {/* barra de status do celular */}
            <div aria-hidden className="flex items-center justify-between bg-[#202c33] px-5 pt-2 pb-0.5 text-[11.5px] font-semibold text-[#e9edef]">
              <span>23:13</span>
              <span className="mx-auto h-4 w-20 rounded-full bg-black/70" />
              <span className="flex items-center gap-1.5">
                <span className="flex items-end gap-[2px]">
                  <span className="h-1.5 w-[3px] rounded-sm bg-current" />
                  <span className="h-2 w-[3px] rounded-sm bg-current" />
                  <span className="h-2.5 w-[3px] rounded-sm bg-current" />
                  <span className="h-3 w-[3px] rounded-sm bg-current" />
                </span>
                <span className="relative h-2.5 w-5 rounded-[3px] border border-current p-[1px]">
                  <span className="block h-full w-3/4 rounded-[1px] bg-current" />
                </span>
              </span>
            </div>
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
            <ol className="wa-fundo flex min-h-[400px] flex-col gap-2 px-3.5 py-4 sm:min-h-[430px]" aria-live="off">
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
            {/* barra de escrever (enfeite) */}
            <div aria-hidden className="flex items-center gap-2 bg-[#0b141a] px-2 pt-1 pb-2.5">
              <div className="flex min-h-10 flex-1 items-center gap-2 rounded-3xl bg-[#2a3942] px-3 text-[14px] text-[#8696a0]">
                <span className="text-[17px] leading-none">☺</span>
                <span className="flex-1">Mensagem</span>
                <Paperclip className="size-4.5 -rotate-45" />
                <Camera className="size-4.5" />
              </div>
              <span className="grid size-10 place-items-center rounded-full bg-[#00a884] text-[#0b141a]">
                <Mic className="size-4.5" />
              </span>
            </div>
          </div>
        </div>

        {/* selos ao redor: o que a cena mostra */}
        <div className="selo-hero selo-verde absolute -top-7 z-10 hidden items-center gap-2.5 rounded-xl bg-white px-3 py-2 lg:-right-2 lg:flex xl:-right-16 2xl:-right-24">
          <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-[#2bd36c] to-[#1fa855] text-white shadow-[0_6px_14px_-6px_rgb(31_168_85/0.9)]">
            <Check className="size-4" strokeWidth={2.8} />
          </span>
          <span className="leading-tight">
            <span className="block text-[13.5px] font-bold text-site-marinho">Resposta na hora</span>
            <span className="block text-[11.5px] text-site-texto">em segundos, sem fila</span>
          </span>
        </div>
        <div className="selo-hero selo-azul absolute bottom-32 z-10 hidden items-center gap-2.5 rounded-xl bg-white px-3 py-2 lg:right-6 lg:flex xl:-right-8 2xl:-right-12">
          <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-[#3b82f6] to-[#1a5df0] text-white shadow-[0_6px_14px_-6px_rgb(26_93_240/0.9)]">
            <Clock3 className="size-4" strokeWidth={2.4} />
          </span>
          <span className="leading-tight">
            <span className="block text-[13.5px] font-bold text-site-marinho">Atendimento 24 horas</span>
            <span className="block text-[11.5px] text-site-texto">de dia, de noite e no feriado</span>
          </span>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-2 lg:hidden">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1fa855]/30 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-site-marinho shadow-[0_8px_18px_-12px_rgb(31_168_85/0.7)]">
          <Check className="size-3.5 text-[#1fa855]" strokeWidth={3} /> Resposta na hora
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-site-azul/30 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-site-marinho shadow-[0_8px_18px_-12px_rgb(26_93_240/0.7)]">
          <Clock3 className="size-3.5 text-site-azul" strokeWidth={2.6} /> Atendimento 24 horas
        </span>
      </div>
      <figcaption className="mt-3 text-center lg:absolute lg:inset-x-0 lg:-bottom-12 lg:mt-0 text-[12.5px] text-site-texto">
        Exemplo ilustrativo de conversa.
      </figcaption>
    </figure>
  );
}
