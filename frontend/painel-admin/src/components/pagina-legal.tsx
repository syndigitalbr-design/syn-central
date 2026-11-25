import Link from "next/link";
import type { ReactNode } from "react";

/** Moldura das páginas públicas (Privacidade e Termos): abrem sem login, exigidas pelo Google. */
export function PaginaLegal({ titulo, atualizada, children }: { titulo: string; atualizada: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <p className="mb-2 font-titulo text-lg font-extrabold tracking-wide">SynGroup · SYN Central</p>
      <article className="cartao space-y-4 p-6 leading-relaxed sm:p-8 [&_h2]:mt-6 [&_h2]:font-titulo [&_h2]:text-xl [&_h2]:font-extrabold [&_li]:ml-5 [&_li]:list-disc">
        <h1 className="font-titulo text-3xl font-extrabold">{titulo}</h1>
        <p className="text-sm text-tinta-suave">Última atualização: {atualizada}</p>
        {children}
      </article>
      <nav className="mt-6 flex gap-4 text-sm font-bold">
        <Link href="/privacidade" className="underline">
          Privacidade
        </Link>
        <Link href="/termos" className="underline">
          Termos de uso
        </Link>
      </nav>
    </main>
  );
}
