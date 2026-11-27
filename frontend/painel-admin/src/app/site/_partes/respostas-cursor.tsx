"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

/**
 * As respostas da SYN com um "mouse" que vai até a bolinha azul de cada caixa e clica, uma por vez, em loop
 * (27/11/2026). Só anda quando a parte está na tela; quem pede menos movimento vê tudo parado.
 */
export function RespostasComCursor({ itens }: { itens: string[] }) {
  const lista = useRef<HTMLUListElement>(null);
  const [ativa, setAtiva] = useState<number | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [clicou, setClicou] = useState(false);

  useEffect(() => {
    const ul = lista.current;
    if (!ul || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    let visivel = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const limpar = () => timers.splice(0).forEach(clearTimeout);

    const passo = () => {
      if (!visivel) return;
      const caixas = ul.querySelectorAll<HTMLElement>("li");
      const alvo = caixas[i % caixas.length];
      if (!alvo) return;
      // a ponta da seta vai para o meio da bolinha azul da caixa (a seta tem a ponta em ~4,3 px
      // dentro do desenho de 28 px). As medidas são em relação à lista (a <ul> é "relative").
      const bolinha = alvo.querySelector<HTMLElement>(".resposta-bolinha") ?? alvo;
      setAtiva(null);
      setPos({
        x: bolinha.offsetLeft + bolinha.offsetWidth / 2 - 4,
        y: bolinha.offsetTop + bolinha.offsetHeight / 2 - 3,
      });
      timers.push(
        setTimeout(() => {
          setClicou(true);
          setAtiva(i % caixas.length);
        }, 820),
        setTimeout(() => setClicou(false), 1300),
        setTimeout(() => {
          i++;
          passo();
        }, 2300),
      );
    };

    const obs = new IntersectionObserver(
      ([e]) => {
        const antes = visivel;
        visivel = e.isIntersecting;
        if (visivel && !antes) passo();
        if (!visivel) {
          limpar();
          setAtiva(null);
        }
      },
      { threshold: 0.35 },
    );
    obs.observe(ul);
    return () => {
      limpar();
      obs.disconnect();
    };
  }, []);

  return (
    <div className="relative">
      <ul ref={lista} className="relative grid content-center gap-3">
        {itens.map((r, i) => (
          <li
            key={r}
            data-ativa={ativa === i ? "" : undefined}
            className="resposta-caixa flex items-start gap-4 rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgb(23_28_51/0.05)]"
          >
            <span className="resposta-bolinha mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-site-azul text-white">
              <Check className="size-4" strokeWidth={2.6} />
            </span>
            <span className="text-[16px] leading-relaxed font-medium text-site-marinho">{r}</span>
          </li>
        ))}
      </ul>
      {pos && (
        <span
          aria-hidden
          data-clicou={clicou ? "" : undefined}
          className="cursor-demo pointer-events-none absolute top-0 left-0 z-10"
          style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
        >
          <svg viewBox="0 0 24 24" className="size-7 drop-shadow-[0_4px_6px_rgb(23_28_51/0.35)]">
            <path d="M4 2.5 19.5 11l-6.6 1.6 3.9 7.4-2.9 1.5-3.9-7.5L5 19.2Z" fill="#171c33" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
        </span>
      )}
    </div>
  );
}
