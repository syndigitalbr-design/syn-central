"use client";

import { useEffect, useRef, useState } from "react";

/**
 * O resumo de um nicho do Comportamento ("Tom alegre, Emojis" / "Nenhum marcado") AO VIVO
 * (10/12/2026): muda quando alguém marca uma caixinha, espelha de outro cliente ou a IA marca
 * analisando as conversas. Antes ficava o que veio do servidor, e parecia que nada tinha sido marcado.
 */
export function ResumoNicho({ inicial }: { inicial: string[] }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [nomes, setNomes] = useState(inicial);
  useEffect(() => {
    const li = ref.current?.closest("li");
    const form = ref.current?.closest("form");
    if (!li || !form) return;
    const ler = () => {
      const marcados = [...li.querySelectorAll<HTMLInputElement>("input[data-nome]:checked")].map((i) => i.dataset.nome!);
      setNomes(marcados);
      li.dataset.marcado = marcados.length ? "sim" : "nao";
    };
    ler();
    form.addEventListener("change", ler);
    form.addEventListener("reset", () => setTimeout(ler));
    return () => form.removeEventListener("change", ler);
  }, []);
  return (
    <span ref={ref} className="block text-xs text-tinta-suave">
      {nomes.length ? nomes.join(", ") : "Nenhum marcado"}
    </span>
  );
}
