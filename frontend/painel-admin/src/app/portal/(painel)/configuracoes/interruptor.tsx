"use client";

import { useOptimistic, useState, useTransition } from "react";

/**
 * Interruptor azul (layout SYN): muda na hora e salva por trás. Se não der certo, volta sozinho e
 * mostra o aviso embaixo (ex.: "A SYN ainda está preparando a sua IA").
 */
export function Interruptor({ ligado, mudar, rotulo }: { ligado: boolean; mudar: (v: boolean) => Promise<string | null | void>; rotulo: string }) {
  const [valor, setValor] = useOptimistic(ligado);
  const [aviso, setAviso] = useState<string | null>(null);
  const [, comecar] = useTransition();
  return (
    <span className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        role="switch"
        aria-checked={valor}
        aria-label={rotulo}
        onClick={() =>
          comecar(async () => {
            setAviso(null);
            setValor(!valor);
            const erro = await mudar(!valor);
            if (erro) setAviso(erro);
          })
        }
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${valor ? "bg-[#2563eb] shadow-[0_0_14px_rgb(37_99_235/0.5)]" : "bg-trilho"}`}
      >
        <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${valor ? "left-6" : "left-1"}`} />
      </button>
      {aviso && (
        <span role="alert" className="max-w-56 text-right text-[11.5px] leading-snug text-vermelho-suave">
          {aviso}
        </span>
      )}
    </span>
  );
}
