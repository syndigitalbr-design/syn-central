"use client";

import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * Botão que abre uma janela por cima da tela (04/12/2026, "+ Nova meta"). O conteúdo pode ser de
 * servidor (formulários com ações). Fecha no X, clicando fora ou com Esc.
 */
export function BotaoModal({
  rotulo,
  titulo,
  children,
  className = "botao botao-primario",
  cheioNoCelular = false,
}: {
  rotulo: ReactNode;
  titulo: string;
  children: ReactNode;
  className?: string;
  /** No celular a janela ocupa a tela toda e cabe certinho acima do teclado (chats). */
  cheioNoCelular?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [visivel, setVisivel] = useState<{ altura: number; topo: number } | null>(null);

  // 11/12/2026 (bug do celular: "a tela buga e vai pra baixo" ao digitar): quando o teclado abre, a
  // parte visível da tela encolhe e o navegador empurra tudo. A janela acompanha a parte visível.
  useEffect(() => {
    if (!aberto || !cheioNoCelular) return;
    const vv = window.visualViewport;
    if (!vv) return;
    const medir = () => setVisivel({ altura: vv.height, topo: vv.offsetTop });
    medir();
    vv.addEventListener("resize", medir);
    vv.addEventListener("scroll", medir);
    return () => {
      vv.removeEventListener("resize", medir);
      vv.removeEventListener("scroll", medir);
    };
  }, [aberto, cheioNoCelular]);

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
        <div
          className={`fixed inset-x-0 top-0 bottom-0 z-50 grid place-items-center sm:p-6 ${cheioNoCelular ? "max-sm:p-0" : "p-3"}`}
          style={cheioNoCelular && visivel ? { top: visivel.topo, height: visivel.altura, bottom: "auto" } : undefined}
          role="dialog"
          aria-modal="true"
          aria-label={titulo}
        >
          <button type="button" aria-label="Fechar" className="fundo-entra absolute inset-0 bg-black/60" onClick={() => setAberto(false)} />
          <div
            className={`janela-entra cartao relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto overscroll-contain p-4 sm:p-5 ${cheioNoCelular ? "max-sm:flex max-sm:h-full max-sm:max-h-none max-sm:flex-col max-sm:rounded-none max-sm:border-0 max-sm:p-3" : ""}`}
          >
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
