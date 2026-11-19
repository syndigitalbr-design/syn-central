"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Atualiza a tela a cada `segundos`, só com a aba visível (ao voltar para a aba, o painel já
 * atualiza sozinho). Complementa os avisos ao vivo: coisas como "humano esperando há 12 min"
 * mudam com o tempo, mesmo sem ninguém mexer em nada.
 */
export function AtualizarSozinho({ segundos = 30 }: { segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, segundos * 1000);
    return () => clearInterval(timer);
  }, [router, segundos]);
  return null;
}
