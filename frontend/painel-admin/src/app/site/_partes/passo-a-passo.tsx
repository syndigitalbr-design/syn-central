"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BellRing, CalendarCheck2, Check, Cpu, MessageCircle, Zap } from "lucide-react";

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

  // 03/12/2026: visual leve (pedido do Matheus: "pesado, roxo parece IA"): fundo claro, cartões
  // brancos com borda fina, uma cor só (o azul da marca), sem brilho. O celular de exemplo continua.
  return (
    <ol ref={lista} className="relative mt-10 space-y-6 sm:space-y-8">
      {/* o trilho (cinza claro) e o quanto já foi percorrido (azul) */}
      <span aria-hidden className="absolute top-6 bottom-6 left-[19px] w-0.5 rounded-full bg-[#e3e8f0]" />
      <span aria-hidden className="absolute top-6 bottom-6 left-[19px] w-0.5 overflow-hidden rounded-full">
        <span ref={trilho} className="passo-trilho block h-full w-full rounded-full" style={{ transform: "scaleY(0)" }} />
      </span>
      {passos.map((p, i) => {
        const Icone = ICONES[i % ICONES.length];
        return (
          <li key={p.titulo} data-ativo={i < ativos ? "" : undefined} className="passo revelar relative pl-[56px] sm:pl-[72px]">
            <span className="passo-bolinha absolute top-6 left-0 grid size-10 place-items-center rounded-full border font-site-titulo text-[16px] font-semibold">
              {i + 1}
            </span>
            <div className="passo-cartao grid items-center gap-6 rounded-[20px] p-5 sm:p-7 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10 lg:p-8">
              <div>
                <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold tracking-[0.1em] text-site-azul uppercase">
                  <Icone aria-hidden className="size-4" strokeWidth={2.2} /> Passo {i + 1}
                </span>
                <h3 className="mt-2 text-[21px] leading-snug font-semibold text-site-marinho sm:text-[24px]">{p.titulo}</h3>
                <p className="mt-3 text-[16px] leading-relaxed text-site-texto">{p.texto}</p>
                {p.destaques && (
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {p.destaques.map((d) => (
                      <li key={d} className="inline-flex items-center gap-1.5 rounded-full bg-[#f1f5fb] px-3 py-1.5 text-[13px] font-medium text-site-marinho">
                        <Check aria-hidden className="size-3.5 text-[#1fa855]" strokeWidth={3} /> {d}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {/* o exemplo numa "tela" de celular, com o WhatsApp de verdade */}
              <div className="w-full rounded-[22px] bg-[#0b0d0e] p-[3px] shadow-[0_24px_48px_-32px_rgb(11_20_26/0.55)]">
                <div className="overflow-hidden rounded-[19px] bg-[#0b141a]">
                  <div aria-hidden className="flex items-center gap-2.5 bg-[#202c33] px-3 py-2">
                    <span className="grid size-8 place-items-center rounded-full bg-[#00a884] text-[12px] font-bold text-white">SE</span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[13.5px] font-medium text-[#e9edef]">Sua empresa</span>
                      <span className="block text-[11px] text-[#8696a0]">online</span>
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#e9edef] uppercase">Exemplo</span>
                  </div>
                  <div className="wa-fundo px-4 py-4 sm:px-5">{p.cena}</div>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
