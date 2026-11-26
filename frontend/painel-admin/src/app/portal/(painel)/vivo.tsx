"use client";

import { useEffect, useState } from "react";

/**
 * PEÇAS "VIVAS" DO PAINEL DO CLIENTE (26/11/2026): números que sobem contando e a conversa que
 * abre já no fim. Quem pediu menos movimento no aparelho (acessibilidade) vê tudo parado.
 */

const semMovimento = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Número que sobe de 0 até o valor (só na primeira vez que aparece). */
export function Contador({ valor, casas = 0, sufixo = "" }: { valor: number; casas?: number; sufixo?: string }) {
  // durante a animação mostra o valor "andando"; fora dela, sempre o valor de verdade
  const [andando, setAndando] = useState<number | null>(null);
  const [inicial] = useState(valor);
  useEffect(() => {
    if (semMovimento() || inicial === 0) return;
    const inicio = performance.now();
    const dur = 900;
    let id = 0;
    const passo = (t: number) => {
      const p = Math.min(1, (t - inicio) / dur);
      setAndando(p < 1 ? inicial * (1 - Math.pow(1 - p, 3)) : null);
      if (p < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [inicial]);
  const n = andando ?? valor;
  return (
    <span className="tabular-nums">
      {n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}
      {sufixo}
    </span>
  );
}

/** Rola a lista da conversa até a última mensagem ao abrir. */
export function RolarParaFim({ alvo }: { alvo: string }) {
  useEffect(() => {
    const el = document.getElementById(alvo);
    if (el) el.scrollTop = el.scrollHeight;
  }, [alvo]);
  return null;
}
