"use client";

import { useOptimistic, useTransition } from "react";

/** Interruptor azul (layout SYN): muda na hora e salva por trás. */
export function Interruptor({ ligado, mudar, rotulo }: { ligado: boolean; mudar: (v: boolean) => Promise<void>; rotulo: string }) {
  const [valor, setValor] = useOptimistic(ligado);
  const [, comecar] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={valor}
      aria-label={rotulo}
      onClick={() =>
        comecar(async () => {
          setValor(!valor);
          await mudar(!valor);
        })
      }
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${valor ? "bg-[#2563eb] shadow-[0_0_14px_rgb(37_99_235/0.7)]" : "bg-[#1e2a4d]"}`}
    >
      <span className={`absolute top-1 size-5 rounded-full bg-white transition-all ${valor ? "left-6" : "left-1"}`} />
    </button>
  );
}
