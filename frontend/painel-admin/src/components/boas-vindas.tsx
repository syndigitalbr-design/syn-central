"use client";

import { useEffect, useMemo, useState } from "react";

/**
 * Animação de boas-vindas logo depois do login (25/11/2026, refeita), ~3,5 s:
 *  0,0 s  fundo com manchas de cor se mexendo e partículas subindo;
 *  0,1 s  a foto GRANDE entra com um "pop" e um anel de brilho girando;
 *  0,9 s  a foto é "arrastada" para o lado e a frase aparece LETRA POR LETRA (cada uma sobe e
 *         entra em foco);
 *  3,0 s  tudo se afasta (zoom suave) e a tela de Início aparece.
 * Só uma vez por login (a tela apaga o aviso "syn_bem_vindo" no fim).
 */
const LETRA_MS = 32;

export function BoasVindas({ nome, foto, frase }: { nome: string; foto: string | null; frase: string }) {
  const [fase, setFase] = useState<"foto" | "texto" | "saindo" | "fim">("foto");
  const palavras = useMemo(() => frase.split(" "), [frase]);
  // partículas: posições fixas
  const particulas = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ x: (i * 37.3) % 100, d: (i % 9) * 0.35, t: 3 + (i % 5) })), []);

  useEffect(() => {
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tempos = reduzido
      ? [setTimeout(() => setFase("texto"), 0), setTimeout(() => setFase("fim"), 1600)]
      : [setTimeout(() => setFase("texto"), 900), setTimeout(() => setFase("saindo"), 3000), setTimeout(() => setFase("fim"), 3550)];
    return () => tempos.forEach(clearTimeout);
  }, []);

  // o aviso só some no fim (a tela pode se atualizar sozinha no meio da animação)
  useEffect(() => {
    if (fase === "fim") document.cookie = "syn_bem_vindo=; path=/; max-age=0";
  }, [fase]);

  if (fase === "fim") return null;
  const comTexto = fase !== "foto";
  // atraso de cada letra (contando todas as letras da frase, em ordem)
  const inicioDaPalavra = palavras.reduce<number[]>((acc, p, i) => [...acc, i === 0 ? 0 : acc[i - 1] + palavras[i - 1].length], []);

  return (
    <div aria-live="polite" className={`bv-tela fixed inset-0 z-[100] grid place-items-center overflow-hidden ${fase === "saindo" ? "bv-saindo" : ""}`}>
      {/* fundo vivo */}
      <span aria-hidden className="bv-mancha bv-mancha-1" />
      <span aria-hidden className="bv-mancha bv-mancha-2" />
      <span aria-hidden className="bv-mancha bv-mancha-3" />
      {particulas.map((p, i) => (
        <span key={i} aria-hidden className="bv-particula" style={{ left: `${p.x}%`, animationDelay: `${p.d}s`, animationDuration: `${p.t}s` }} />
      ))}

      <div className="relative flex max-w-[94vw] items-center justify-center gap-6 sm:gap-10">
        {/* foto grande: entra com "pop" e depois vai para o lado (o texto abre espaço) */}
        <div className={`bv-foto relative shrink-0 transition-transform duration-700 ease-[cubic-bezier(.2,.8,.2,1)] ${comTexto ? "scale-[0.82]" : "scale-100"}`}>
          <span aria-hidden className="bv-anel absolute -inset-3 rounded-full" />
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto do perfil
            <img src={foto} alt="" className="relative size-40 rounded-full border-4 border-contorno object-cover shadow-[6px_6px_0_var(--sombra)] sm:size-56" />
          ) : (
            <span className="relative grid size-40 place-items-center rounded-full border-4 border-contorno bg-secundaria font-titulo text-7xl font-extrabold text-[#211d3a] shadow-[6px_6px_0_var(--sombra)] sm:size-56 sm:text-8xl">
              {nome.charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        {/* a frase, letra por letra */}
        <p
          className={`min-w-0 overflow-hidden font-titulo leading-[1.1] font-extrabold transition-[max-width,opacity] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] ${
            comTexto ? "max-w-[60vw] opacity-100" : "max-w-0 opacity-0"
          }`}
          style={{ fontSize: "clamp(1.8rem, 4.6vw, 4.2rem)" }}
        >
          <span className="sr-only">{frase}</span>
          <span aria-hidden>
            {palavras.map((p, iP) => (
              <span key={iP} className="inline-block whitespace-nowrap">
                {[...p].map((ch, iC) => (
                  <span
                    key={iC}
                    className={comTexto ? "bv-letra" : "opacity-0"}
                    style={{ animationDelay: `${((inicioDaPalavra[iP] + iC) * LETRA_MS) / 1000 + 0.15}s` }}
                  >
                    {ch}
                  </span>
                ))}
                {iP < palavras.length - 1 && <span>&nbsp;</span>}
              </span>
            ))}
          </span>
        </p>
      </div>
    </div>
  );
}
