"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export type Passo = { titulo: string; texto: string; cena: ReactNode };

/**
 * "Como funciona" como passo a passo (27/11/2026): um trilho à esquerda que se enche de azul
 * conforme a página desce (mostra em que passo você está) e cada número acende ao ser alcançado.
 */
export function PassoAPasso({ passos }: { passos: Passo[] }) {
  const lista = useRef<HTMLOListElement>(null);
  const [progresso, setProgresso] = useState(0);
  const [ativos, setAtivos] = useState(0);

  useEffect(() => {
    const calcular = () => {
      const ol = lista.current;
      if (!ol) return;
      const linha = window.innerHeight * 0.55;
      const r = ol.getBoundingClientRect();
      setProgresso(Math.max(0, Math.min(1, (linha - r.top) / r.height)));
      const bolinhas = ol.querySelectorAll<HTMLElement>(".passo-bolinha");
      let n = 0;
      bolinhas.forEach((b) => {
        if (b.getBoundingClientRect().top <= linha) n++;
      });
      setAtivos(n);
    };
    calcular();
    window.addEventListener("scroll", calcular, { passive: true });
    window.addEventListener("resize", calcular);
    return () => {
      window.removeEventListener("scroll", calcular);
      window.removeEventListener("resize", calcular);
    };
  }, []);

  return (
    <ol ref={lista} className="relative mt-14 space-y-14 sm:space-y-20">
      {/* o trilho (cinza) e o quanto já foi percorrido (azul) */}
      <span aria-hidden className="absolute top-6 bottom-6 left-[23px] w-[3px] rounded-full bg-site-linha" />
      <span
        aria-hidden
        className="absolute top-6 left-[23px] w-[3px] rounded-full bg-gradient-to-b from-site-azul to-[#6f9bff] shadow-[0_0_12px_rgb(26_93_240/0.5)]"
        style={{ height: `calc((100% - 3rem) * ${progresso})` }}
      />
      {passos.map((p, i) => (
        <li key={p.titulo} data-ativo={i < ativos ? "" : undefined} className="passo revelar relative grid gap-6 pl-[72px] lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-14">
          <span className="passo-bolinha absolute top-0 left-0 grid size-12 place-items-center rounded-full border-2 border-site-azul/30 bg-white font-site-titulo text-[18px] font-semibold text-site-azul shadow-[0_0_0_6px_#fff]">
            {i + 1}
          </span>
          <div>
            <p className="text-[12.5px] font-semibold tracking-[0.12em] text-site-azul uppercase">
              Passo {i + 1} de {passos.length}
            </p>
            <h3 className="mt-2 text-[22px] font-semibold text-site-marinho sm:text-[26px]">{p.titulo}</h3>
            <p className="mt-3 max-w-md text-[16px] leading-relaxed text-site-texto">{p.texto}</p>
          </div>
          <div>{p.cena}</div>
        </li>
      ))}
    </ol>
  );
}
