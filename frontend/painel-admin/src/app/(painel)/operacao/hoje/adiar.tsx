"use client";

import { useContext, useTransition } from "react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";

/** "Adiar 1 dia" de um clique (aba Hoje). */
export function BotaoAdiar({ ids, adiar }: { ids: string[]; adiar: (ids: string[], dias: number) => Promise<Resultado> }) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [indo, comecar] = useTransition();
  return (
    <button
      type="button"
      disabled={indo || somenteLeitura}
      className="botao botao-secundario px-2.5 py-1 text-xs"
      onClick={() => comecar(async () => void (await adiar(ids, 1)))}
    >
      {indo ? "…" : "Adiar 1 dia"}
    </button>
  );
}
