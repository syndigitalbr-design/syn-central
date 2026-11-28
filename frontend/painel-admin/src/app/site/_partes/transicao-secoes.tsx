"use client";

import { useEffect } from "react";

/** Uma parada: o id da seção e, se quiser, um ajuste (px) de onde a página para (negativo = um pouco acima). */
export type Parada = string | { id: string; ajuste?: number };

/**
 * Transição automática entre "paradas" do site (27/11/2026, só no computador).
 *
 *  - PARA BAIXO: quando a próxima parada já está aparecendo (ou vai aparecer com esse giro), um giro
 *    leva a página suavemente até ela. Numa parada que cabe na tela (ex.: a simulação), um giro já
 *    sai para a próxima.
 *  - PARA CIMA: estando no começo de uma parada (ou um pouco abaixo dele), um giro volta para o que
 *    vem antes (a parada anterior, ou a tela logo acima, o que estiver mais perto).
 *  - Dentro de uma seção mais alta que a tela, a rolagem é normal.
 *
 * Trava: durante a transição e por 0,55 s depois dela, nenhum giro mexe a página (vai até o fim,
 * sem tremer, por mais que a pessoa gire). Se os giros continuam chegando (rolagem rápida ou o
 * embalo do touchpad), a trava se estende até eles pararem, no máximo 1,4 s depois de chegar.
 * Depois disso tudo volta ao normal: nunca fica travado.
 * 28/11/2026: ao começar, a transição para a rolagem suave do próprio navegador que ainda estava
 * em andamento (com o scroll rápido, as duas brigavam e a tela dava "flicks").
 */
export function TransicaoSecoes({ paradas }: { paradas: Parada[] }) {
  useEffect(() => {
    const computador = window.matchMedia("(min-width: 1024px) and (hover: hover) and (pointer: fine)");
    const lista = paradas.map((p) => (typeof p === "string" ? { id: p, ajuste: 0 } : { id: p.id, ajuste: p.ajuste ?? 0 }));
    let animando = false;
    /** Até quando os giros são ignorados depois de uma transição (ms do relógio da página). */
    let bloqueadoAte = 0;
    /** Limite da trava estendida (giros seguidos depois de chegar). */
    let bloqueioMax = 0;
    let quadro = 0;

    const posicoes = () =>
      lista
        .map((p) => ({ el: document.getElementById(p.id), ajuste: p.ajuste }))
        .filter((p): p is { el: HTMLElement; ajuste: number } => !!p.el)
        .map((p) => ({ el: p.el, y: Math.round(p.el.getBoundingClientRect().top + window.scrollY + p.ajuste) }));

    const animar = (destino: number) => {
      animando = true;
      const raiz = document.documentElement;
      const antes = raiz.style.scrollBehavior;
      raiz.style.scrollBehavior = "auto";
      // para a rolagem suave do navegador que ainda esteja em andamento (rolagem rápida)
      window.scrollTo(0, window.scrollY);
      const inicio = window.scrollY;
      const max = raiz.scrollHeight - window.innerHeight;
      const alvo = Math.max(0, Math.min(max, destino));
      const distancia = alvo - inicio;
      const dur = Math.min(1000, 600 + Math.abs(distancia) * 0.25);
      const t0 = performance.now();
      const passo = (t: number) => {
        const p = Math.min(1, (t - t0) / dur);
        const suave = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        window.scrollTo(0, Math.round(inicio + distancia * suave));
        if (p < 1) {
          quadro = requestAnimationFrame(passo);
          return;
        }
        raiz.style.scrollBehavior = antes;
        animando = false;
        // um respiro fixo depois de chegar: os giros "atrasados" não mexem a página (sem tremer)
        const agora = performance.now();
        bloqueadoAte = agora + 550;
        bloqueioMax = agora + 1400;
      };
      quadro = requestAnimationFrame(passo);
    };

    const aoGirar = (e: WheelEvent) => {
      if (!computador.matches || e.ctrlKey || e.deltaY === 0) return;
      const sentido = Math.sign(e.deltaY);
      // durante a transição e logo depois dela, NENHUM giro mexe a página
      const agora = performance.now();
      if (animando || agora < bloqueadoAte) {
        e.preventDefault();
        // giros ainda chegando logo depois da chegada: espera eles pararem (sem passar do limite)
        if (!animando) bloqueadoAte = Math.min(bloqueioMax, Math.max(bloqueadoAte, agora + 200));
        return;
      }
      const y = window.scrollY;
      const vh = window.innerHeight;
      const ps = posicoes();
      const passoGiro = Math.min(Math.abs(e.deltaY), vh * 0.5);

      if (sentido > 0) {
        // numa parada que cabe na tela: um giro já vai para a próxima
        const aqui = ps.findIndex((p) => Math.abs(y - p.y) <= 6 && p.el.offsetHeight <= vh + 8);
        if (aqui >= 0) {
          const seguinte = ps[aqui + 1];
          const fim = ps[aqui].y + ps[aqui].el.offsetHeight;
          e.preventDefault();
          animar(seguinte ? seguinte.y : fim);
          return;
        }
        // a próxima parada que já aparece na tela, ou que vai aparecer com este giro
        const proxima = ps.find((p) => p.y > y + 4 && p.y - y < vh + passoGiro);
        if (proxima) {
          e.preventDefault();
          animar(proxima.y);
        }
        return;
      }

      const cabe = (p: { el: HTMLElement }) => p.el.offsetHeight <= vh + 8;
      // para cima: no começo de uma parada (ou logo abaixo dele), volta para o que vem antes
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        if (y >= p.y - 4 && y <= p.y + vh * 0.3) {
          const ant = i > 0 ? ps[i - 1] : null;
          e.preventDefault();
          // a anterior cabe na tela (ex.: a simulação): volta direto para ela, centralizada
          animar(ant && cabe(ant) ? ant.y : Math.max(ant ? ant.y : -Infinity, p.y - vh));
          return;
        }
        // logo abaixo de uma parada que cabe na tela (ainda aparecendo um pedaço dela): volta para ela
        if (cabe(p) && y > p.y + 4 && y < p.y + p.el.offsetHeight + vh * 0.2) {
          e.preventDefault();
          animar(p.y);
          return;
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
