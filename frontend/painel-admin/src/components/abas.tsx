"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Abas({ base, itens }: { base: string; itens: [string, string][] }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Partes da clínica" className="-mx-4 mb-6 overflow-x-auto overflow-y-hidden border-b border-linha px-4 md:mx-0 md:px-0">
      <ul className="flex min-w-max gap-1">
        {itens.map(([sufixo, texto]) => {
          const href = sufixo ? `${base}/${sufixo}` : base;
          const ativo = caminho === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={ativo ? "page" : undefined}
                className={`-mb-px block border-b-2 px-3 py-2.5 text-[15px] ${
                  ativo
                    ? "border-acao font-semibold text-tinta"
                    : "border-transparent text-tinta-suave hover:text-tinta"
                }`}
              >
                {texto}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
