"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Abas({
  base,
  itens,
  rotulo = "Partes do cliente",
}: {
  base: string;
  itens: [string, string][];
  rotulo?: string;
}) {
  const caminho = usePathname();
  return (
    <nav aria-label={rotulo} className="mb-3">
      {/* quebra linha quando não cabe (nada de arrastar para o lado) */}
      <ul className="flex flex-wrap gap-1">
        {itens.map(([sufixo, texto]) => {
          const href = sufixo ? `${base}/${sufixo}` : base;
          return (
            <li key={href}>
              <Link href={href} aria-current={caminho === href ? "page" : undefined} className="pilula px-3 text-[15px]">
                {texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
