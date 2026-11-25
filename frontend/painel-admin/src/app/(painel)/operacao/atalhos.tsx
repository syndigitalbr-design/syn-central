"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Atalhos da Operação (etapa 3): N = novo lead · / = buscar · R = registrar contato (com a ficha
 * aberta) · Esc = fechar a ficha. Não disparam enquanto se digita num campo.
 */
export function AtalhosOperacao({ fechar }: { fechar: string | null }) {
  const router = useRouter();
  useEffect(() => {
    const ao = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape" && fechar) return router.push(fechar, { scroll: false });
      if (alvo.closest("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        router.push("/operacao/novo");
      } else if (e.key === "/") {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('input[name="busca"]')?.focus();
      } else if ((e.key === "r" || e.key === "R") && fechar) {
        e.preventDefault();
        document.getElementById("registrar-tipo")?.focus();
      }
    };
    window.addEventListener("keydown", ao);
    return () => window.removeEventListener("keydown", ao);
  }, [router, fechar]);
  return null;
}
