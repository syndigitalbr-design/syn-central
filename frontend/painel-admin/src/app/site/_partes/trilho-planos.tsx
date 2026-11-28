"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useArrastarComMouse } from "./arrastar";

/**
 * Os cartões dos planos (27/11/2026). Na tela estreita (celular, ou janela pequena no computador)
 * ficam um ao lado do outro e passam arrastando, com o dedo ou com o mouse. O cartão que está no
 * meio ganha a borda (data-centro). Na tela larga, viram a grade normal.
 */
export function TrilhoPlanos({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLUListElement>(null);
  useArrastarComMouse(ref);

  useEffect(() => {
    const ul = ref.current;
    if (!ul) return;
    let quadro = 0;
    const marcar = () => {
      quadro = 0;
      const itens = Array.from(ul.querySelectorAll<HTMLElement>(":scope > li"));
      if (window.innerWidth >= 1024) {
        itens.forEach((li) => li.removeAttribute("data-centro"));
        return;
      }
      const meio = ul.scrollLeft + ul.clientWidth / 2;
      let melhor: HTMLElement | null = null;
      let menor = Infinity;
      for (const li of itens) {
        const d = Math.abs(li.offsetLeft + li.offsetWidth / 2 - meio);
        if (d < menor) {
          menor = d;
          melhor = li;
        }
      }
      itens.forEach((li) => li.toggleAttribute("data-centro", li === melhor));
    };
    const pedir = () => {
      if (!quadro) quadro = requestAnimationFrame(marcar);
    };
    marcar();
    ul.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    return () => {
      cancelAnimationFrame(quadro);
      ul.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
    };
  }, []);

  return (
    <ul ref={ref} className={`relative ${className}`}>
      {children}
    </ul>
  );
}
