"use client";

import { useEffect, useState } from "react";

/**
 * PEÇAS "VIVAS" DO PAINEL DO CLIENTE (26/11/2026): números que sobem contando e a conversa que
 * abre já no fim. Quem pediu menos movimento no aparelho (acessibilidade) vê tudo parado.
 */

const semMovimento = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Número que sobe até o valor (só na primeira vez que aparece). Rápido (0,35 s) e saindo de 60% do
 * valor, não do zero: no celular, uma contagem longa a partir do 0 parecia dado errado.
 */
export function Contador({ valor, casas = 0, sufixo = "" }: { valor: number; casas?: number; sufixo?: string }) {
  // durante a animação mostra o valor "andando"; fora dela, sempre o valor de verdade
  const [andando, setAndando] = useState<number | null>(null);
  const [inicial] = useState(valor);
  useEffect(() => {
    if (semMovimento() || inicial === 0) return;
    const inicio = performance.now();
    const dur = 350;
    const de = 0.6;
    let id = 0;
    const passo = (t: number) => {
      const p = Math.min(1, (t - inicio) / dur);
      setAndando(p < 1 ? inicial * (de + (1 - de) * (1 - Math.pow(1 - p, 3))) : null);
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

/** Rola a lista até a última mensagem ao abrir, ao trocar de conversa e quando chega mensagem (`chave`). */
export function RolarParaFim({ alvo, chave = "" }: { alvo: string; chave?: string }) {
  useEffect(() => {
    const el = document.getElementById(alvo);
    if (el) el.scrollTop = el.scrollHeight;
  }, [alvo, chave]);
  return null;
}
