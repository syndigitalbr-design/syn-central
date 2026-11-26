"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { PERGUNTAS } from "@/lib/site/conteudo";

/** FAQ em sanfona: uma aberta por vez; abre e fecha deslizando (altura animada pela grade). */
export function Perguntas() {
  const [aberta, setAberta] = useState<number | null>(0);
  const base = useId();
  return (
    <ul className="divide-y divide-site-linha border-y border-site-linha">
      {PERGUNTAS.map((p, i) => {
        const aberto = aberta === i;
        const idResposta = `${base}-r${i}`;
        return (
          <li key={p.pergunta}>
            <h3>
              <button
                type="button"
                aria-expanded={aberto}
                aria-controls={idResposta}
                onClick={() => setAberta(aberto ? null : i)}
                className="group flex min-h-16 w-full items-center justify-between gap-6 py-5 text-left text-[16.5px] font-semibold text-site-marinho transition-colors hover:text-site-azul sm:text-[17.5px]"
              >
                {p.pergunta}
                <span
                  aria-hidden
                  className={`grid size-8 shrink-0 place-items-center rounded-full border transition-[transform,background-color,border-color,color] duration-300 ${
                    aberto
                      ? "rotate-45 border-site-azul bg-site-azul text-white"
                      : "border-site-linha text-site-marinho group-hover:border-site-azul/40"
                  }`}
                >
                  <Plus className="size-4" strokeWidth={2.2} />
                </span>
              </button>
            </h3>
            <div
              id={idResposta}
              role="region"
              className={`grid transition-[grid-template-rows] duration-300 ease-out ${aberto ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
            >
              <div className="overflow-hidden" inert={!aberto}>
                <p className="max-w-3xl pb-6 text-[16px] leading-relaxed text-site-texto">
                  {p.resposta}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
