"use client";

import { useEffect } from "react";
import { deslizar, rodaDeMouse } from "@/lib/rolagem";

/** Depois de um gesto de touchpad, espera isto antes de voltar a assumir a roda. */
const TOUCHPAD_MS = 300;

/** Quem rola nesta direção, a partir de onde está o mouse. null = deixa com o navegador. */
function quemRola(alvo: EventTarget | null, delta: number): HTMLElement | null {
  for (let el = alvo instanceof Element ? alvo : null; el; el = el.parentElement) {
    if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight) continue;
    const raiz = el === document.scrollingElement;
    const estilo = getComputedStyle(el);
    if (!raiz && !/auto|scroll/.test(estilo.overflowY)) continue;
    if (estilo.flexDirection === "column-reverse") return null; // montada de baixo para cima: a posição é negativa
    if (raiz && document.body.style.overflow === "hidden") return null;
    if (delta < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return el;
    if (/contain|none/.test(estilo.overscrollBehaviorY)) return null; // janela no fim: não rola a tela de trás
  }
  return null;
}

/**
 * ROLAGEM SUAVE (26/12/2026, pedido do Matheus): cada giro da roda do mouse desliza em vez de pular
 * 100 px. Vale para o conteúdo, o menu, as janelas e as listas. Touchpad, toque, teclado, barra de
 * rolagem, as Conversas (data-rolagem-normal) e Mac continuam com o navegador, que já desliza. Parado, não gasta nada.
 */
export function RolagemSuave() {
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) return;
    let el: HTMLElement | null = null;
    let pos = 0;
    let destino = 0;
    let posto = 0; // onde a tela ficou de verdade depois do último passo
    let antes = 0;
    let quadro = 0;
    let touchpad = -Infinity;

    const parar = () => {
      cancelAnimationFrame(quadro);
      quadro = 0;
      el?.removeAttribute("data-rolando");
      el = null;
    };
    const passo = (agora: number) => {
      // outra coisa mexeu na rolagem (teclado, barra, troca de tela): ela manda
      if (!el?.isConnected || Math.abs(el.scrollTop - posto) > 2) return parar();
      pos = deslizar(pos, destino, Math.min(50, Math.max(1, agora - antes)));
      antes = agora;
      el.scrollTo({ top: pos, behavior: "instant" });
      posto = el.scrollTop;
      if (pos === destino) return parar();
      quadro = requestAnimationFrame(passo);
    };
    const aoGirar = (e: WheelEvent) => {
      if (e.defaultPrevented || !e.cancelable || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return;
      if (!rodaDeMouse(e as WheelEvent & { wheelDeltaY?: number })) touchpad = e.timeStamp;
      if (e.timeStamp - touchpad < TOUCHPAD_MS) return parar();
      // número com o cursor dentro: a roda muda o valor, como sempre
      if (e.target instanceof HTMLInputElement && e.target.type === "number" && e.target === document.activeElement) return;
      // conversas: as mensagens começam por baixo e a lista troca de tamanho rolando; o navegador cuida (26/12/2026)
      if (e.target instanceof Element && e.target.closest("[data-rolagem-normal]")) return parar();
      const quem = quemRola(e.target, e.deltaY);
      if (!quem) return;
      e.preventDefault();
      const px = e.deltaMode === 1 ? e.deltaY * 34 : e.deltaMode === 2 ? e.deltaY * quem.clientHeight : e.deltaY;
      if (quem !== el) {
        parar();
        el = quem;
        el.setAttribute("data-rolando", "");
        pos = destino = posto = quem.scrollTop;
      } else if (Math.sign(px) !== Math.sign(destino - pos)) destino = pos; // mudou de direção: obedece na hora
      destino = Math.min(quem.scrollHeight - quem.clientHeight, Math.max(0, destino + px));
      if (!quadro) {
        antes = performance.now();
        quadro = requestAnimationFrame(passo);
      }
    };
    document.addEventListener("wheel", aoGirar, { passive: false });
    document.addEventListener("pointerdown", parar);
    return () => {
      document.removeEventListener("wheel", aoGirar);
      document.removeEventListener("pointerdown", parar);
      parar();
    };
  }, []);
  return null;
}
