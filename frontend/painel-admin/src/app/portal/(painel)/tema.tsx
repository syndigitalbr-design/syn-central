"use client";

import { Moon, Sun } from "lucide-react";
import { useTema, type Tema } from "@/components/tema";

const OPCOES: [Tema, string, typeof Moon][] = [
  ["escuro", "Escuro", Moon],
  ["claro", "Claro", Sun],
];

/**
 * Escolha do tema no painel do cliente (layout SYN): "Escuro | Claro", lado a lado. Fica no menu
 * lateral e em Configurações → Geral. A escolha vale para este navegador.
 */
export function EscolhaTema({ grande = false }: { grande?: boolean }) {
  const [tema, mudar] = useTema();
  return (
    <div role="radiogroup" aria-label="Tema do painel" className={`grid grid-cols-2 gap-1 rounded-full border border-linha bg-superficie p-1 ${grande ? "w-full max-w-xs" : ""}`}>
      {OPCOES.map(([valor, nome, Icone]) => {
        const atual = tema === valor;
        return (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={atual}
            onClick={() => mudar(valor)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full font-medium transition ${grande ? "px-4 py-2 text-[13px]" : "px-2 py-1.5 text-xs"} ${
              atual ? "bg-[#2563eb] text-white shadow-[0_6px_18px_-8px_rgb(37_99_235/0.9)]" : "text-tinta-media hover:text-tinta"
            }`}
          >
            <Icone aria-hidden className="size-3.5" />
            {nome}
          </button>
        );
      })}
    </div>
  );
}
