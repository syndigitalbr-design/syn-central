"use client";

import { useEffect, useState } from "react";
import { Video, X } from "lucide-react";

type Chamado = { id: string; deNome: string; titulo: string; link: string };

/** Dois toques curtos (sem arquivo de som). Se o navegador bloquear o som, só aparece o aviso. */
function tocar() {
  try {
    const ctx = new AudioContext();
    [0, 0.25].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.12, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
  } catch {
    /* sem som */
  }
}

/**
 * Aviso grande quando um sócio te chama para uma reunião (Operação → Reuniões → Chamar).
 * "Entrar na reunião" abre o Meet; "Agora não" fecha. Nos dois casos o chamado não volta.
 */
export function ChamadoReuniao({ marcarVisto }: { marcarVisto: (id: string) => Promise<void> }) {
  const [fila, setFila] = useState<Chamado[]>([]);
  useEffect(() => {
    const ao = (e: Event) => {
      const c = (e as CustomEvent<Chamado>).detail;
      setFila((f) => (f.some((x) => x.id === c.id) ? f : [...f, c]));
      tocar();
    };
    window.addEventListener("syn:chamado", ao);
    return () => window.removeEventListener("syn:chamado", ao);
  }, []);
  const atual = fila[0];
  if (!atual) return null;
  const fechar = () => {
    setFila((f) => f.slice(1));
    void marcarVisto(atual.id);
  };
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/45 p-4" role="alertdialog" aria-modal aria-labelledby="chamado-titulo">
      <div className="cartao relative w-full max-w-md space-y-4 p-6 text-center">
        <button type="button" onClick={fechar} aria-label="Fechar" className="absolute top-3 right-3 rounded-full p-1 hover:bg-superficie-2">
          <X className="size-5" />
        </button>
        <span aria-hidden className="mx-auto grid size-16 animate-pulse place-items-center rounded-full border-2 border-contorno bg-secundaria text-[#211d3a]">
          <Video className="size-8" />
        </span>
        <div>
          <p id="chamado-titulo" className="font-titulo text-2xl font-extrabold">
            {atual.deNome} está te chamando
          </p>
          <p className="mt-1 text-tinta-suave">para a reunião “{atual.titulo}”</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <a href={atual.link} target="_blank" rel="noreferrer" onClick={fechar} className="botao botao-primario px-5 py-2.5 text-base">
            Entrar na reunião ↗
          </a>
          <button type="button" onClick={fechar} className="botao botao-secundario px-4 py-2.5">
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}
