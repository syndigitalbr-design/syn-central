"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, EyeOff } from "lucide-react";

/**
 * Bloco que se oculta com um clique (03/12/2026, pedido do Matheus: "clicar e tudo ficar ocultado e só
 * volta se eu abrir de novo, mas continua rodando"). Só esconde da tela: o que está dentro continua
 * valendo e salvo. A escolha fica guardada neste navegador (cada bloco pela sua `chave`).
 */
const avisar = new Set<() => void>();
const lerOculto = (chave: string) => {
  try {
    return localStorage.getItem(`syn-oculto:${chave}`) === "1";
  } catch {
    return false;
  }
};

export function Recolhivel({
  chave,
  rotulo,
  children,
}: {
  chave: string;
  rotulo: string;
  children: ReactNode;
}) {
  const oculto = useSyncExternalStore(
    (cb) => {
      avisar.add(cb);
      return () => avisar.delete(cb);
    },
    () => lerOculto(chave),
    () => false,
  );
  const trocar = () => {
    try {
      localStorage.setItem(`syn-oculto:${chave}`, oculto ? "0" : "1");
    } catch {
      // sem localStorage: só nesta tela
    }
    avisar.forEach((cb) => cb());
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {oculto ? (
          <p className="flex items-center gap-2 text-sm text-tinta-suave">
            <EyeOff aria-hidden className="size-4" /> {rotulo} oculto. Continua
            valendo normalmente; só não aparece aqui.
          </p>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={trocar}
          aria-expanded={!oculto}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-linha px-3 py-1 text-xs font-bold text-tinta-suave transition hover:text-tinta"
        >
          {oculto ? "Mostrar" : "Ocultar"}
          <ChevronDown
            aria-hidden
            className={`size-3.5 transition ${oculto ? "" : "rotate-180"}`}
          />
        </button>
      </div>
      <div hidden={oculto}>{children}</div>
    </div>
  );
}
