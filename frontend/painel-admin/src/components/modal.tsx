"use client";

import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * Botão que abre uma janela por cima da tela (04/12/2026, "+ Nova meta"). O conteúdo pode ser de
 * servidor (formulários com ações). Fecha no X, clicando fora ou com Esc.
 */
export function BotaoModal({ rotulo, titulo, children, className = "botao botao-primario" }: { rotulo: ReactNode; titulo: string; children: ReactNode; className?: string }) {
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", aoTeclar);
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      document.body.style.overflow = antes === "hidden" ? "" : antes;
    };
  }, [aberto]);

  return (
    <>
      <button type="button" className={className} onClick={() => setAberto(true)} aria-haspopup="dialog" aria-expanded={aberto}>
        {rotulo}
      </button>
      {aberto && (
        <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={titulo}>
          <button type="button" aria-label="Fechar" className="absolute inset-0 bg-black/60" onClick={() => setAberto(false)} />
          <div className="cartao relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-titulo text-xl font-extrabold">{titulo}</h2>
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-contorno hover:bg-superficie-2">
                <X aria-hidden className="size-4" strokeWidth={2.5} />
              </button>
            </div>
            {children}
          </div>
        </div>
      )}
    </>
  );
}
