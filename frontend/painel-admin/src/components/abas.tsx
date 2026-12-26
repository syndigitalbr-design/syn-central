"use client";

import { usePathname } from "next/navigation";
import { LinkRapido } from "./link-rapido";

export function Abas({
  base,
  itens,
  rotulo = "Partes do cliente",
  alertas = {},
}: {
  base: string;
  itens: [string, string][];
  rotulo?: string;
  /** Abas com algo pendente (sufixo → o que falta): ganham borda vermelha. */
  alertas?: Record<string, string>;
}) {
  const caminho = usePathname();
  return (
    <nav aria-label={rotulo} className="mb-2.5">
      {/* quebra linha quando não cabe (nada de arrastar para o lado) */}
      <ul className="flex flex-wrap gap-1.5">
        {itens.map(([sufixo, texto]) => {
          const href = sufixo ? `${base}/${sufixo}` : base;
          const falta = alertas[sufixo];
          return (
            <li key={href}>
              <LinkRapido
                href={href}
                aria-current={caminho === href ? "page" : undefined}
                title={falta ? `Falta: ${falta}` : undefined}
                className={`pilula aba-botao ${falta ? "!border-[#b4403a]" : ""}`}
              >
                {texto}
                {falta && <span aria-label={`Falta: ${falta}`} className="size-2 rounded-full bg-[#b4403a]" />}
              </LinkRapido>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
