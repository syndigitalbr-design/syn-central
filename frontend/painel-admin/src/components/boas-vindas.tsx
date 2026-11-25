"use client";

import { useEffect, useState } from "react";

/**
 * Animação de boas-vindas logo depois do login (25/11/2026), ~3,5 s:
 * a foto aparece no centro → vai para o lado → a frase é "digitada" letra por letra → tudo some
 * e a tela de Início aparece. Só uma vez por login (a tela apaga o aviso "syn_bem_vindo").
 */
export function BoasVindas({ nome, foto, frase }: { nome: string; foto: string | null; frase: string }) {
  const [fase, setFase] = useState<"foto" | "lado" | "texto" | "saindo" | "fim">("foto");
  const [letras, setLetras] = useState(0);

  useEffect(() => {
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduzido) {
      // quem pediu menos movimento no sistema: só a frase, sem animação
      const tempos = [
        setTimeout(() => {
          setFase("texto");
          setLetras(frase.length);
        }, 0),
        setTimeout(() => setFase("fim"), 1500),
      ];
      return () => tempos.forEach(clearTimeout);
    }
    const tempos = [
      setTimeout(() => setFase("lado"), 650),
      setTimeout(() => setFase("texto"), 1000),
      setTimeout(() => setFase("saindo"), 3000),
      setTimeout(() => setFase("fim"), 3500),
    ];
    return () => tempos.forEach(clearTimeout);
  }, [frase.length]);

  // letra por letra (~1,6 s para a frase inteira)
  useEffect(() => {
    if (fase !== "texto" || letras >= frase.length) return;
    const t = setTimeout(() => setLetras((n) => n + 1), Math.max(18, 1600 / frase.length));
    return () => clearTimeout(t);
  }, [fase, letras, frase.length]);

  // o aviso só some no fim (a tela pode se atualizar sozinha no meio da animação)
  useEffect(() => {
    if (fase === "fim") document.cookie = "syn_bem_vindo=; path=/; max-age=0";
  }, [fase]);

  if (fase === "fim") return null;
  const deLado = fase !== "foto";
  return (
    <div
      aria-live="polite"
      className={`fixed inset-0 z-[100] grid place-items-center bg-[radial-gradient(circle_at_30%_30%,color-mix(in_srgb,var(--acao)_35%,var(--papel)),var(--papel)_70%)] transition-opacity duration-500 ${
        fase === "saindo" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex max-w-[90vw] items-center gap-5">
        <div
          className={`boas-vindas-foto shrink-0 transition-all duration-500 ease-out ${deLado ? "translate-x-0 scale-90" : "translate-x-[calc(50%+1.25rem)] scale-110"}`}
        >
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto do perfil
            <img src={foto} alt="" className="size-24 rounded-full border-4 border-contorno object-cover shadow-[4px_4px_0_var(--sombra)] sm:size-32" />
          ) : (
            <span className="grid size-24 place-items-center rounded-full border-4 border-contorno bg-secundaria font-titulo text-5xl font-extrabold text-[#211d3a] shadow-[4px_4px_0_var(--sombra)] sm:size-32">
              {nome.charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        <p
          className={`min-w-0 font-titulo text-2xl leading-tight font-extrabold transition-opacity duration-300 sm:text-4xl ${deLado ? "opacity-100" : "opacity-0"}`}
        >
          {frase.slice(0, letras)}
          {fase === "texto" && letras < frase.length && <span className="ml-0.5 inline-block w-[3px] animate-pulse bg-tinta align-middle">&nbsp;</span>}
          <span className="sr-only">{frase}</span>
        </p>
      </div>
    </div>
  );
}
