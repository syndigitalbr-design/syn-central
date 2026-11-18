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
    <nav aria-label={rotulo} className="-mx-4 mb-7 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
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
