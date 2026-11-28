"use client";

import { useEffect } from "react";

/**
 * Transição automática entre "paradas" do site (27/11/2026, só no computador).
 *
 * `paradas` são seções, na ordem da página. Com a rodinha:
 *  - PARA BAIXO: quando o começo da próxima parada aparece na tela, um giro leva a página suavemente
 *    até o começo dela (ex.: fim de "O que muda" → começo do "Como funciona").
 *  - PARA CIMA: estando no começo de uma parada (ou logo abaixo dele), um giro volta suavemente para
 *    o que vem antes (a parada anterior, ou a tela logo acima, o que estiver mais perto).
 *  - Dentro de uma seção mais alta que a tela, a rolagem é normal.
 * Depois que a transição começa, ela vai até o fim sozinha: os giros seguintes (e a "inércia" do
 * touchpad) são ignorados até a rodinha parar.
 */
export function TransicaoSecoes({ paradas }: { paradas: string[] }) {
  useEffect(() => {
    const computador = window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)");
    let animando = false;
    let ultimoGiro = 0;
    let quadro = 0;

    const posicoes = () =>
      paradas
        .map((id) => document.getElementById(id))
        .filter((el): el is HTMLElement => !!el)
        .map((el) => ({ el, y: Math.round(el.getBoundingClientRect().top + window.scrollY) }));

    const animar = (destino: number) => {
      animando = true;
      const raiz = document.documentElement;
      const antes = raiz.style.scrollBehavior;
      raiz.style.scrollBehavior = "auto";
      const inicio = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const alvo = Math.max(0, Math.min(max, destino));
      const distancia = alvo - inicio;
      const dur = Math.min(1150, 650 + Math.abs(distancia) * 0.3);
      const t0 = performance.now();
      const passo = (t: number) => {
        const p = Math.min(1, (t - t0) / dur);
        const suave = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        window.scrollTo(0, inicio + distancia * suave);
        if (p < 1) {
          quadro = requestAnimationFrame(passo);
          return;
        }
        raiz.style.scrollBehavior = antes;
        // só solta quando a rodinha parar de girar (a inércia do touchpad não atrapalha)
        const esperar = () => {
          if (performance.now() - ultimoGiro > 280) animando = false;
          else setTimeout(esperar, 90);
        };
        esperar();
      };
      quadro = requestAnimationFrame(passo);
    };

    const aoGirar = (e: WheelEvent) => {
      if (!computador.matches || e.ctrlKey) return;
      ultimoGiro = performance.now();
      if (animando) {
        e.preventDefault();
        return;
      }
      const y = window.scrollY;
      const vh = window.innerHeight;
      const lista = posicoes();
      if (e.deltaY > 0) {
        // está numa parada que cabe na tela (ex.: a simulação): um giro já sai para o que vem depois
        const aqui = lista.findIndex((p) => Math.abs(y - p.y) <= 6 && p.el.offsetHeight <= vh + 8);
        if (aqui >= 0) {
          const fim = lista[aqui].y + lista[aqui].el.offsetHeight;
          const seguinte = lista[aqui + 1];
          e.preventDefault();
          animar(seguinte && seguinte.y <= fim + 8 ? seguinte.y : fim);
          return;
        }
        // a próxima parada (abaixo) cujo começo já está aparecendo na tela
        const proxima = lista.find((p) => p.y > y + 4 && p.y - y < vh * 0.92);
        if (proxima) {
          e.preventDefault();
          animar(proxima.y);
        }
        return;
      }
      if (e.deltaY < 0) {
        // está no começo de uma parada (ou um pouco abaixo dele): volta para o que vem antes
        for (let i = lista.length - 1; i >= 0; i--) {
          const p = lista[i];
          if (y >= p.y - 4 && y <= p.y + vh * 0.3) {
            const anterior = i > 0 ? lista[i - 1].y : -Infinity;
            e.preventDefault();
            animar(Math.max(anterior, p.y - vh));
            return;
          }
        }
      }
    };

    window.addEventListener("wheel", aoGirar, { passive: false });
    return () => {
      window.removeEventListener("wheel", aoGirar);
      cancelAnimationFrame(quadro);
    };
  }, [paradas]);
  return null;
}
