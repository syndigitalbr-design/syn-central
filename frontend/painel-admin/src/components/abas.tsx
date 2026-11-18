"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Abas({
  base,
  itens,
  rotulo = "Partes da clínica",
}: {
  base: string;
  itens: [string, string][];
  rotulo?: string;
}) {
  const caminho = usePathname();
  return (
    <nav aria-label={rotulo} className="mb-3 overflow-x-auto pb-1 [scrollbar-width:thin]">
      <ul className="flex min-w-max gap-1.5">
        {itens.map(([sufixo, texto]) => {
          const href = sufixo ? `${base}/${sufixo}` : base;
          return (
            <li key={href}>
              <Link href={href} aria-current={caminho === href ? "page" : undefined} className="pilula">
                {texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
