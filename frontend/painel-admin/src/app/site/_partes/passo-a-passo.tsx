"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BellRing, CalendarCheck2, Cpu, EllipsisVertical, MessageCircle, Zap } from "lucide-react";

export type Passo = { titulo: string; texto: string; cena: ReactNode; destaques?: string[] };

/**
 * "Como funciona" como passo a passo (27/11/2026): um trilho à esquerda que se enche de azul
 * conforme a página desce (mostra em que passo você está) e cada número acende ao ser alcançado.
 *
 * O enchimento é um `scaleY` (só a GPU trabalha, não trava no celular) com uma transição curta:
 * ele "desliza" de um número ao outro em vez de pular a cada evento de rolagem. A conta roda no
 * máximo uma vez por quadro (requestAnimationFrame). Cada passo é um cartão com o texto e o exemplo
 * lado a lado (no computador) ou um embaixo do outro (no celular), bem juntos.
 */
/** Um ícone por passo (no lugar da foto do contato; o número fica só na linha). */
const ICONES = [MessageCircle, Cpu, Zap, CalendarCheck2, BellRing];
/** Uma cor por passo (destaca cada um). */
const CORES = ["#3b82f6", "#8b5cf6", "#06b6d4", "#22c55e", "#f59e0b"];

export function PassoAPasso({ passos }: { passos: Passo[] }) {
  const lista = useRef<HTMLOListElement>(null);
  const trilho = useRef<HTMLSpanElement>(null);
  const [ativos, setAtivos] = useState(0);

  useEffect(() => {
    let quadro = 0;
    const calcular = () => {
      quadro = 0;
      const ol = lista.current;
      if (!ol) return;
      const linha = window.innerHeight * 0.55;
      const r = ol.getBoundingClientRect();
      const progresso = Math.max(0, Math.min(1, (linha - r.top) / r.height));
      // muda o estilo direto (sem render do React a cada rolagem)
      if (trilho.current) trilho.current.style.transform = `scaleY(${progresso})`;
      const bolinhas = ol.querySelectorAll<HTMLElement>(".passo-bolinha");
      let n = 0;
      bolinhas.forEach((b) => {
        if (b.getBoundingClientRect().top + b.offsetHeight / 2 <= linha) n++;
      });
      setAtivos(n);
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
    <ol ref={lista} className="relative mt-10 space-y-7 sm:space-y-9">
      {/* o trilho (cinza) e o quanto já foi percorrido (verde do WhatsApp) */}
      <span aria-hidden className="absolute top-6 bottom-6 left-[22px] w-1 rounded-full bg-[#222d34]" />
      <span aria-hidden className="absolute top-6 bottom-6 left-[22px] w-1 overflow-hidden rounded-full">
        <span ref={trilho} className="passo-trilho block h-full w-full rounded-full" style={{ transform: "scaleY(0)" }} />
      </span>
      {passos.map((p, i) => (
        <li
          key={p.titulo}
          data-ativo={i < ativos ? "" : undefined}
          style={{ "--cor-passo": CORES[i % CORES.length] } as CSSProperties}
          className="passo revelar relative pl-[60px] sm:pl-[76px]"
        >
          <span className="passo-bolinha absolute top-3 left-0 grid size-12 place-items-center rounded-full border-2 font-site-titulo text-[18px] font-semibold">
            {i + 1}
          </span>
          {/* uma "janela" de conversa do WhatsApp por passo */}
          <div className="passo-cartao overflow-hidden rounded-[22px]">
            <div className="flex items-center gap-3 bg-[#202c33] px-4 py-3 sm:px-5">
              {(() => {
                const Icone = ICONES[i % ICONES.length];
                return (
                  <span className="passo-avatar grid size-11 shrink-0 place-items-center rounded-full text-white">
                    <Icone className="size-5" strokeWidth={2.2} />
                  </span>
                );
              })()}
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[17px] font-semibold text-[#e9edef] sm:text-[19px]">{p.titulo}</h3>
                <p className="text-[12.5px] text-[#8696a0]">
                  Passo {i + 1} de {passos.length} · <span className="text-[#00a884]">online</span>
                </p>
              </div>
              <EllipsisVertical aria-hidden className="size-5 shrink-0 text-[#aebac1]" />
            </div>
            <div className="passo-corpo grid items-center gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10 lg:p-8">
              {/* a explicação num cartão como o "dados do contato" do WhatsApp */}
              <div className="rounded-2xl bg-[#111b21]/92 p-5 shadow-[0_10px_30px_-18px_rgb(0_0_0/0.9)] backdrop-blur-sm">
                <p className="text-[16px] leading-relaxed text-[#d1d7db]">{p.texto}</p>
                {p.destaques && (
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {p.destaques.map((d) => (
                      <li key={d} className="rounded-full border border-[#00a884]/35 bg-[#00a884]/12 px-3 py-1.5 text-[13px] font-medium text-[#7ae3c8]">
                        ✓ {d}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {/* o exemplo numa "tela" de celular, com o WhatsApp de verdade */}
              <div className="mx-auto w-full max-w-[420px] rounded-[30px] bg-[#0b0d0e] p-2 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.95)] ring-1 ring-white/5">
                <div className="overflow-hidden rounded-[23px] bg-[#0b141a]">
                  <div aria-hidden className="flex items-center gap-2.5 bg-[#202c33] px-3 py-2">
                    <span className="grid size-8 place-items-center rounded-full bg-[#00a884] text-[12px] font-bold text-white">SE</span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[13.5px] font-medium text-[#e9edef]">Sua empresa</span>
                      <span className="block text-[11px] text-[#8696a0]">online</span>
                    </span>
                    <span className="rounded-full bg-[#ffd279]/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#ffd279] uppercase">Exemplo</span>
                  </div>
                  <div className="wa-fundo px-3 py-3">{p.cena}</div>
                </div>
              </div>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
