"use client";

import { useEffect, type RefObject } from "react";

/**
 * Arrastar com o MOUSE uma fileira que rola para o lado (no dedo o navegador já faz sozinho).
 * Enquanto arrasta, o "encaixe" (snap) fica desligado; ao soltar, volta e o item se ajeita.
 * Se arrastou de verdade, o clique de soltar não conta (não aperta botão sem querer).
 */
export function useArrastarComMouse(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let apertou = false;
    let arrastou = false;
    let inicioX = 0;
    let inicioScroll = 0;

    const descer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      // sem isso o navegador começa a selecionar o texto e puxa a fileira de volta
      e.preventDefault();
      apertou = true;
      arrastou = false;
      inicioX = e.clientX;
      inicioScroll = el.scrollLeft;
    };
    const mover = (e: PointerEvent) => {
      if (!apertou) return;
      const dx = e.clientX - inicioX;
      if (!arrastou && Math.abs(dx) > 6) {
        arrastou = true;
        el.style.scrollSnapType = "none";
        el.style.cursor = "grabbing";
        el.style.userSelect = "none";
      }
      if (arrastou) el.scrollLeft = inicioScroll - dx;
    };
    const soltar = () => {
      if (!apertou) return;
      apertou = false;
      el.style.cursor = "";
      el.style.userSelect = "";
      if (arrastou) {
        // devolve o encaixe e deixa o navegador ajeitar no item mais perto
        const fim = el.scrollLeft;
        el.style.scrollSnapType = "";
        el.scrollLeft = fim;
      }
    };
    const clicar = (e: MouseEvent) => {
      if (arrastou) {
        e.preventDefault();
        e.stopPropagation();
        arrastou = false;
      }
    };

    el.addEventListener("pointerdown", descer);
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    el.addEventListener("click", clicar, true);
    el.addEventListener("dragstart", (e) => e.preventDefault());
    return () => {
      el.removeEventListener("pointerdown", descer);
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      el.removeEventListener("click", clicar, true);
    };
  }, [ref]);
}
