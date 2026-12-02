"use client";

import { useState } from "react";

/**
 * A frase do Início (03/12/2026): muda a cada F5 ou cada vez que a pessoa volta ao Início, mas fica a
 * MESMA enquanto a página está aberta (a atualização automática de 10 s traz outra e é ignorada).
 */
export function FraseInicio({
  frase,
}: {
  frase: { texto: string; autor?: string };
}) {
  const [fixa] = useState(frase);
  return (
    <figure className="mt-2 max-w-xl border-l-4 border-acao pl-3">
      <blockquote className="font-titulo text-lg leading-snug font-extrabold italic sm:text-xl">
        “{fixa.texto}”
      </blockquote>
      {fixa.autor && (
        <figcaption className="mt-1 text-sm font-bold opacity-75">
          — {fixa.autor}
        </figcaption>
      )}
    </figure>
  );
}
