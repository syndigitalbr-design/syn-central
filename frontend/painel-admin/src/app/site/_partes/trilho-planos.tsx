"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useArrastarComMouse } from "./arrastar";

/**
 * Os cartões dos planos (27/11/2026). Na tela estreita (celular, ou janela pequena no computador)
 * ficam um ao lado do outro e passam arrastando, com o dedo ou com o mouse. O cartão que está no
 * meio ganha a borda (data-centro). Na tela larga, viram a grade normal.
 * Em cima, na tela estreita, os botões com o nome de cada plano: mostram qual está na tela e, com um
 * toque, levam até ele (cartões compridos: ninguém precisa arrastar às cegas).
 */
export function TrilhoPlanos({
  children,
  className = "",
  rotulos = [],
}: {
  children: ReactNode;
  className?: string;
  rotulos?: { nome: string; cor: string }[];
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [ativo, setAtivo] = useState(0);
  useArrastarComMouse(ref);

  const irPara = (i: number) => {
    const ul = ref.current;
    const li = ul?.querySelectorAll<HTMLElement>(":scope > li")[i];
    if (!ul || !li) return;
    ul.scrollTo({ left: li.offsetLeft - (ul.clientWidth - li.offsetWidth) / 2, behavior: "smooth" });
  };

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
      if (melhor) setAtivo(itens.indexOf(melhor));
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
    <>
      {rotulos.length > 0 && (
        <>
        {/* fica preso no topo enquanto a pessoa lê um cartão comprido, até o fim dos planos */}
        <div className="sticky top-[4.5rem] z-20 lg:hidden">
          <div role="tablist" aria-label="Escolha o plano" className="mx-auto flex w-full max-w-sm gap-1 rounded-full border border-site-linha bg-white/95 p-1 shadow-[0_10px_24px_-16px_rgb(10_16_48/0.45)] backdrop-blur">
            {rotulos.map((r, i) => (
              <button
                key={r.nome}
                type="button"
                role="tab"
                aria-selected={ativo === i}
                onClick={() => irPara(i)}
                style={{ "--cor": r.cor } as CSSProperties}
                className={`min-h-10 flex-1 rounded-full text-[14px] font-semibold transition-colors ${
                  ativo === i ? "bg-[var(--cor)] text-white shadow-sm" : "text-site-texto"
                }`}
              >
                {r.nome}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 text-center text-[12.5px] text-site-texto lg:hidden">Toque no nome ou arraste para o lado</p>
        </>
      )}
      <ul ref={ref} className={`relative ${className}`}>
        {children}
      </ul>
    </>
  );
}
