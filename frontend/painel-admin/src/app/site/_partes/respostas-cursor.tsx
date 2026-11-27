"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

/**
 * As respostas da SYN com um "mouse" que marca uma caixa por vez (27/11/2026).
 * As bolinhas começam brancas (nada marcado). A seta vai até a bolinha da 1ª caixa e clica: ela
 * fica azul e continua azul. Depois a 2ª, depois a 3ª. Com as três marcadas, tudo volta a ficar
 * branco e a animação recomeça. Só anda quando a parte está na tela; quem pede menos movimento
 * vê as três já marcadas, paradas.
 */
export function RespostasComCursor({ itens }: { itens: string[] }) {
  const lista = useRef<HTMLUListElement>(null);
  /** Quantas caixas já foram marcadas (as primeiras `marcadas` ficam azuis). */
  const [marcadas, setMarcadas] = useState(0);
  /** A caixa que acabou de ser clicada (ganha o destaque). */
  const [ativa, setAtiva] = useState<number | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [clicou, setClicou] = useState(false);

  useEffect(() => {
    const ul = lista.current;
    if (!ul) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setTimeout(() => setMarcadas(itens.length), 0);
      return () => clearTimeout(t);
    }
    let i = 0;
    let visivel = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const limpar = () => timers.splice(0).forEach(clearTimeout);

    const irPara = (n: number) => {
      const caixa = ul.querySelectorAll<HTMLElement>("li")[n];
      const bolinha = caixa?.querySelector<HTMLElement>(".resposta-bolinha");
      if (!bolinha) return;
      // a ponta da seta (≈4,3 px dentro do desenho) no meio da bolinha; medidas em relação à <ul>
      setPos({
        x: bolinha.offsetLeft + bolinha.offsetWidth / 2 - 4,
        y: bolinha.offsetTop + bolinha.offsetHeight / 2 - 3,
      });
    };

    const passo = () => {
      if (!visivel) return;
      const total = ul.querySelectorAll("li").length;
      if (i >= total) {
        // as três marcadas: espera um pouco, desmarca tudo e recomeça
        timers.push(
          setTimeout(() => {
            setAtiva(null);
            setMarcadas(0);
            i = 0;
          }, 1400),
          setTimeout(passo, 2100),
        );
        return;
      }
      const n = i;
      irPara(n);
      timers.push(
        setTimeout(() => {
          setClicou(true);
          setMarcadas(n + 1);
          setAtiva(n);
        }, 820),
        setTimeout(() => setClicou(false), 1300),
        setTimeout(() => {
          i = n + 1;
          passo();
        }, 2100),
      );
    };

    const obs = new IntersectionObserver(
      ([e]) => {
        const antes = visivel;
        visivel = e.isIntersecting;
        if (visivel && !antes) {
          i = 0;
          setMarcadas(0);
          passo();
        }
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
  }, [itens.length]);

  return (
    <div className="relative">
      <ul ref={lista} className="relative grid content-center gap-3">
        {itens.map((r, i) => (
          <li
            key={r}
            data-ativa={ativa === i ? "" : undefined}
            data-marcada={i < marcadas ? "" : undefined}
            className="resposta-caixa flex items-start gap-4 rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgb(23_28_51/0.05)]"
          >
            <span className="resposta-bolinha mt-0.5 grid size-7 shrink-0 place-items-center rounded-full">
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
