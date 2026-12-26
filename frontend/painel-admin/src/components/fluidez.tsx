"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** Só mostra a barrinha se a tela demorar mais que isso (senão ela só piscaria). */
const DEMOROU_MS = 120;
/** Rede de segurança: a barrinha nunca fica presa na tela. */
const DESISTE_MS = 12_000;
const ENTRA_MS = 200;

/**
 * FLUIDEZ (26/12/2026): barrinha no topo enquanto a próxima tela não chega, o link clicado já aparece
 * marcado na hora e o conteúdo novo entra suave. Trocar de aba anima só o que está abaixo das abas.
 */
export function Fluidez() {
  const caminho = usePathname();
  const busca = useSearchParams().toString();
  const [indo, setIndo] = useState(false);
  const relogios = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clicado = useRef<HTMLElement | null>(null);
  const anterior = useRef(caminho);

  useEffect(() => {
    const parar = () => {
      relogios.current.forEach(clearTimeout);
      relogios.current = [];
      clicado.current?.removeAttribute("data-indo");
      clicado.current = null;
      setIndo(false);
    };
    const aoClicar = (e: MouseEvent) => {
      if (e.defaultPrevented && !(e.target as Element).closest("a[href]")) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      parar();
      clicado.current = a;
      a.setAttribute("data-indo", "");
      relogios.current = [setTimeout(() => setIndo(true), DEMOROU_MS), setTimeout(parar, DESISTE_MS)];
    };
    document.addEventListener("click", aoClicar);
    return () => {
      document.removeEventListener("click", aoClicar);
      parar();
    };
    // recomeça a cada tela: chegou, então a barrinha some
  }, [caminho, busca]);

  useLayoutEffect(() => {
    const de = anterior.current;
    anterior.current = caminho;
    if (de === caminho) return;
    const conteudo = document.getElementById("conteudo-painel")?.firstElementChild;
    if (!conteudo) return;
    const secao = (c: string) => c.split("/").slice(1, c.startsWith("/clinicas/") ? 3 : 2).join("/");
    const abas = secao(de) === secao(caminho) ? conteudo.querySelector('nav a[aria-current="page"]')?.closest("nav") : null;
    const alvos: Element[] = [];
    if (abas) for (let el = abas.nextElementSibling; el; el = el.nextElementSibling) alvos.push(el);
    for (const el of alvos.length ? alvos : [conteudo]) {
      el.animate([{ opacity: 0.2, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], {
        duration: ENTRA_MS,
        easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
      });
    }
  }, [caminho]);

  return indo ? <div aria-hidden className="barra-indo" /> : null;
}
