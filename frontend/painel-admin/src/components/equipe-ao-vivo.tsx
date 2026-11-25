"use client";

import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { Posicao } from "@/lib/cursores";

/**
 * EQUIPE AO VIVO (24/11/2026): mostra onde o sócio está (borda com a foto dele no item do menu)
 * e o ponteiro do mouse dele, em tempo real, quando os dois estão na mesma tela. Esta tela manda a
 * própria posição até ~20 vezes por segundo (só enquanto o mouse mexe ou a página muda).
 */
const Contexto = createContext<Posicao[]>([]);
export const useEquipe = () => use(Contexto);

const ENVIO_MS = 50;
const SOME_APOS_MS = 60_000;

function conteudo(): HTMLElement | null {
  return document.getElementById("conteudo-painel");
}

export function EquipeAoVivo({ children }: { children: ReactNode }) {
  const rota = usePathname();
  const [outros, setOutros] = useState<Posicao[]>([]);
  const ultimoEnvio = useRef(0);
  const pendente = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ultimaPosicao = useRef<{ area: "conteudo" | "menu" | null; x: number; y: number }>({ area: null, x: 0, y: 0 });

  // recebe as posições dos outros
  useEffect(() => {
    const ao = (e: Event) => {
      const { lista, eu } = (e as CustomEvent<{ lista: Posicao[]; eu: string | null }>).detail;
      setOutros(lista.filter((p) => p.id !== eu));
    };
    window.addEventListener("syn:cursores", ao);
    // tira quem parou de mandar há mais de 1 min
    const limpar = setInterval(() => setOutros((l) => l.filter((p) => Date.now() - p.em < SOME_APOS_MS)), 10_000);
    return () => {
      window.removeEventListener("syn:cursores", ao);
      clearInterval(limpar);
    };
  }, []);

  // manda a própria posição
  useEffect(() => {
    const mandar = (saiu = false) => {
      ultimoEnvio.current = Date.now();
      const corpo = JSON.stringify(saiu ? { rota, saiu: true } : { rota, ...ultimaPosicao.current });
      fetch("/api/presenca/cursor", { method: "POST", body: corpo, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
    };
    const agendar = () => {
      const falta = ENVIO_MS - (Date.now() - ultimoEnvio.current);
      if (falta <= 0) return mandar();
      if (!pendente.current) {
        pendente.current = setTimeout(() => {
          pendente.current = undefined;
          mandar();
        }, falta);
      }
    };
    const aoMexer = (e: PointerEvent) => {
      const el = conteudo();
      const caixa = el?.getBoundingClientRect();
      if (el && caixa && e.clientX >= caixa.left) {
        ultimaPosicao.current = { area: "conteudo", x: (e.clientX - caixa.left) / caixa.width, y: e.clientY - caixa.top + el.scrollTop };
      } else {
        ultimaPosicao.current = { area: "menu", x: e.clientX, y: e.clientY };
      }
      agendar();
    };
    const aoSair = () => {
      ultimaPosicao.current = { area: null, x: 0, y: 0 };
      agendar();
    };
    const aoOcultar = () => {
      if (document.hidden) mandar(true);
      else mandar();
    };
    mandar(); // mudou de página: avisa na hora
    window.addEventListener("pointermove", aoMexer, { passive: true });
    document.documentElement.addEventListener("pointerleave", aoSair);
    document.addEventListener("visibilitychange", aoOcultar);
    const vivo = setInterval(() => !document.hidden && mandar(), 20_000);
    return () => {
      window.removeEventListener("pointermove", aoMexer);
      document.documentElement.removeEventListener("pointerleave", aoSair);
      document.removeEventListener("visibilitychange", aoOcultar);
      clearInterval(vivo);
      clearTimeout(pendente.current);
      pendente.current = undefined;
    };
  }, [rota]);

  return (
    <Contexto value={outros}>
      {children}
      <Ponteiros outros={outros.filter((p) => p.rota === rota && p.area)} />
    </Contexto>
  );
}

/** Ponteiros dos outros na mesma tela (setinha colorida + nome). */
function Ponteiros({ outros }: { outros: Posicao[] }) {
  const [, forcar] = useState(0);
  // acompanha a rolagem do conteúdo (a posição é guardada relativa a ele)
  useEffect(() => {
    const el = conteudo();
    if (!el || !outros.length) return;
    const ao = () => forcar((n) => n + 1);
    el.addEventListener("scroll", ao, { passive: true });
    window.addEventListener("resize", ao);
    return () => {
      el.removeEventListener("scroll", ao);
      window.removeEventListener("resize", ao);
    };
  }, [outros.length]);
  if (typeof document === "undefined" || !outros.length) return null;
  const el = conteudo();
  const caixa = el?.getBoundingClientRect();
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {outros.map((p) => {
        const left = p.area === "conteudo" && caixa ? caixa.left + p.x * caixa.width : p.x;
        const top = p.area === "conteudo" && caixa && el ? caixa.top + p.y - el.scrollTop : p.y;
        return (
          <div key={p.id} className="absolute transition-[left,top] duration-75 ease-linear" style={{ left, top }}>
            <svg width="22" height="22" viewBox="0 0 24 24" className="drop-shadow" style={{ color: p.cor }}>
              <path d="M3 2l7.5 19 2.2-7.8L20.5 11z" fill="currentColor" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            <span
              className="ml-4 inline-flex -translate-y-1 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap text-white shadow"
              style={{ background: p.cor }}
            >
              {p.foto && (
                // eslint-disable-next-line @next/next/no-img-element -- foto pequena do perfil
                <img src={p.foto} alt="" className="size-4 rounded-full object-cover" />
              )}
              {p.nome}
            </span>
          </div>
        );
      })}
    </div>
  );
}
