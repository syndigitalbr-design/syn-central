"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

/**
 * No celular: barra fina no topo + menu que abre como gaveta.
 * No computador não aparece (o menu lateral fica sempre visível).
 */
export function GavetaCelular({ topo, children }: { topo: ReactNode; children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  const caminho = usePathname();

  // fecha ao trocar de tela
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fecha a gaveta quando a rota muda
    setAberta(false);
  }, [caminho]);

  // fecha se a janela ficar larga (vira o menu lateral do computador)
  useEffect(() => {
    const largo = window.matchMedia("(min-width: 768px)");
    const aoMudar = () => largo.matches && setAberta(false);
    largo.addEventListener("change", aoMudar);
    return () => largo.removeEventListener("change", aoMudar);
  }, []);

  // trava a rolagem do fundo só enquanto a gaveta está aberta e visível
  useEffect(() => {
    if (!aberta) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes === "hidden" ? "" : antes;
    };
  }, [aberta]);

  return (
    <div className="md:hidden">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b-2 border-contorno bg-lateral px-3 py-2">
        <div className="min-w-0 flex-1">{topo}</div>
        <button
          type="button"
          onClick={() => setAberta(true)}
          aria-label="Abrir menu"
          aria-expanded={aberta}
          className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-contorno bg-acao text-[#211d3a] shadow-[2px_2px_0_var(--sombra)]"
        >
          <Menu aria-hidden className="size-5" strokeWidth={2.5} />
        </button>
      </header>

      {aberta && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-black/60" onClick={() => setAberta(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[82vw] max-w-xs flex-col gap-4 overflow-y-auto border-r-2 border-contorno bg-lateral p-4">
            <button
              type="button"
              onClick={() => setAberta(false)}
              aria-label="Fechar menu"
              className="grid size-9 place-items-center self-end rounded-full text-lateral-suave hover:bg-lateral-realce"
            >
              <X aria-hidden className="size-5" strokeWidth={2.5} />
            </button>
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
