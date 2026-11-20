"use client";

import type { ReactNode } from "react";

/**
 * Confirmação na própria tela, logo abaixo do botão (sem a janela do navegador).
 * `sim` é o botão que confirma: pode ser de enviar formulário (type="submit") ou um clique.
 */
export function PerguntaNaLinha({ pergunta, sim, aoCancelar }: { pergunta: string; sim: ReactNode; aoCancelar: () => void }) {
  return (
    <div role="alertdialog" aria-label="Confirmar" className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-contorno bg-atencao/20 px-3 py-2 text-sm">
      <p className="min-w-0 flex-1 basis-56 font-semibold">{pergunta}</p>
      {sim}
      <button type="button" onClick={aoCancelar} className="rounded-full px-3 py-1 font-bold text-tinta-suave hover:bg-superficie-2 hover:text-tinta">
        Cancelar
      </button>
    </div>
  );
}
