"use client";

import { useEffect } from "react";

/**
 * Transição automática entre partes do site (27/11/2026, só no computador). Rolando para baixo,
 * quando o começo de uma das seções `ids` aparece na tela, um único giro da rodinha leva a página
 * suavemente até o começo dela (ex.: do fim de "O que muda" para o "Como funciona"; do fim do
 * "Como funciona" para a simulação). Para cima, rola normal. Enquanto anima, a rodinha não briga.
 */
export function TransicaoSecoes({ ids }: { ids: string[] }) {
  useEffect(() => {
    const computador = window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)");
    let travado = false;
    let quadro = 0;

    const animar = (destino: number) => {
      travado = true;
      const raiz = document.documentElement;
      const antes = raiz.style.scrollBehavior;
      raiz.style.scrollBehavior = "auto";
      const inicio = window.scrollY;
      const distancia = destino - inicio;
      const dur = Math.min(1100, 550 + Math.abs(distancia) * 0.35);
      const t0 = performance.now();
      const passo = (t: number) => {
        const p = Math.min(1, (t - t0) / dur);
        const suave = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        window.scrollTo(0, inicio + distancia * suave);
        if (p < 1) quadro = requestAnimationFrame(passo);
        else {
          raiz.style.scrollBehavior = antes;
          // segura um pouco mais: a "inércia" do touchpad não passa do ponto
          setTimeout(() => (travado = false), 450);
        }
      };
      quadro = requestAnimationFrame(passo);
    };

    const aoGirar = (e: WheelEvent) => {
      if (!computador.matches) return;
      if (travado) {
        e.preventDefault();
        return;
      }
      if (e.deltaY <= 0 || e.ctrlKey) return;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        const topo = el.getBoundingClientRect().top;
        // o começo da seção já apareceu na parte de baixo da tela, mas ainda não chegou ao topo
        if (topo > 4 && topo < window.innerHeight * 0.92) {
          e.preventDefault();
          animar(window.scrollY + topo);
          return;
        }
      }
    };

    window.addEventListener("wheel", aoGirar, { passive: false });
    return () => {
      window.removeEventListener("wheel", aoGirar);
      cancelAnimationFrame(quadro);
    };
  }, [ids]);
  return null;
}
