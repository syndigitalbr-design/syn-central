"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BellRing,
  CalendarCheck2,
  Check,
  Cpu,
  MessageCircle,
  Zap,
} from "lucide-react";

export type Passo = {
  titulo: string;
  texto: string;
  cena: ReactNode;
  destaques?: string[];
};

/**
 * "Como funciona" (03/12/2026, pedido do Matheus: "um design diferente, mais esticado o WhatsApp").
 * No computador: os passos descem à esquerda e um celular grande fica parado à direita, trocando a
 * cena conforme o passo que está no meio da tela (o passo da vez acende, os outros ficam apagados).
 * No celular: cada passo é um bloco com o texto e o WhatsApp esticado, da largura toda, embaixo.
 * A conta de "qual passo está no meio" roda no máximo uma vez por quadro (requestAnimationFrame).
 */
const ICONES = [MessageCircle, Cpu, Zap, CalendarCheck2, BellRing];

/** A "tela" de WhatsApp (topo com o nome da empresa e o fundo da conversa). */
function TelaWhats({
  children,
  alta = false,
}: {
  children: ReactNode;
  alta?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-[22px] bg-[#0b141a]">
      <div
        aria-hidden
        className="flex items-center gap-2.5 bg-[#202c33] px-3.5 py-2.5"
      >
        <span className="grid size-9 place-items-center rounded-full bg-[#00a884] text-[12.5px] font-bold text-white">
          SE
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[14.5px] font-medium text-[#e9edef]">
            Sua empresa
          </span>
          <span className="block text-[11.5px] text-[#8696a0]">online</span>
        </span>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#e9edef] uppercase">
          Exemplo
        </span>
      </div>
      <div
        className={`wa-fundo flex flex-col justify-center px-4 py-5 sm:px-6 ${alta ? "min-h-[440px]" : "min-h-[260px]"}`}
      >
        {children}
      </div>
    </div>
  );
}

export function PassoAPasso({ passos }: { passos: Passo[] }) {
  const lista = useRef<HTMLOListElement>(null);
  const [ativo, setAtivo] = useState(0);

  useEffect(() => {
    let quadro = 0;
    const calcular = () => {
      quadro = 0;
      const ol = lista.current;
      if (!ol) return;
      const meio = window.innerHeight * 0.5;
      let melhor = 0;
      let menor = Infinity;
      ol.querySelectorAll<HTMLElement>("[data-passo]").forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - meio);
        if (d < menor) {
          menor = d;
          melhor = i;
        }
      });
      setAtivo(melhor);
    };
    const pedir = () => {
      if (!quadro) quadro = requestAnimationFrame(calcular);
    };
    calcular();
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
    };
  }, []);

  return (
    <div className="mt-12 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14 xl:gap-20">
      <ol ref={lista} className="space-y-10 lg:space-y-0">
        {passos.map((p, i) => {
          const Icone = ICONES[i % ICONES.length];
          const aceso = i === ativo;
          return (
            <li
              key={p.titulo}
              data-passo
              className={`como-passo lg:flex lg:min-h-[68vh] lg:items-center ${aceso ? "como-aceso" : ""}`}
            >
              <div className="w-full">
                <div className="flex items-center gap-3">
                  <span className="como-numero grid size-12 shrink-0 place-items-center rounded-2xl font-site-titulo text-[20px] font-semibold">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold tracking-[0.12em] text-[#7aa2ff] uppercase">
                    <Icone aria-hidden className="size-4" strokeWidth={2.2} />{" "}
                    Passo {i + 1} de {passos.length}
                  </span>
                </div>
                <h3 className="mt-4 text-[24px] leading-snug font-semibold text-white sm:text-[30px]">
                  {p.titulo}
                </h3>
                <p className="mt-3 max-w-xl text-[16.5px] leading-relaxed text-[#aab4c8]">
                  {p.texto}
                </p>
                {p.destaques && (
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {p.destaques.map((d) => (
                      <li
                        key={d}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1.5 text-[13px] font-medium text-[#dbe3f1]"
                      >
                        <Check
                          aria-hidden
                          className="size-3.5 text-[#25d366]"
                          strokeWidth={3}
                        />{" "}
                        {d}
                      </li>
                    ))}
                  </ul>
                )}
                {/* no celular: o WhatsApp esticado, da largura toda, logo embaixo do passo */}
                <div className="mt-6 lg:hidden">
                  <TelaWhats>{p.cena}</TelaWhats>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {/* no computador: um celular grande, parado no meio da tela, trocando a cena do passo da vez */}
      <div className="hidden lg:block">
        <div className="sticky top-[calc(50vh-300px)]">
          <div className="como-celular rounded-[34px] p-2.5">
            <div className="relative">
              {passos.map((p, i) => (
                <div
                  key={p.titulo}
                  aria-hidden={i !== ativo}
                  className={`transition-[opacity,transform] duration-500 ${i === ativo ? "relative opacity-100" : "pointer-events-none absolute inset-0 translate-y-3 opacity-0"}`}
                >
                  <TelaWhats alta>{p.cena}</TelaWhats>
                </div>
              ))}
            </div>
          </div>
          {/* em que passo está */}
          <div aria-hidden className="mt-5 flex justify-center gap-2">
            {passos.map((p, i) => (
              <span
                key={p.titulo}
                className={`h-1.5 rounded-full transition-all duration-500 ${i === ativo ? "w-8 bg-[#1a5df0]" : "w-1.5 bg-white/20"}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
