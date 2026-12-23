"use client";

import { useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Fim da lista de conversas (22/12/2026, "nunca carrega 30 conversas pra mais, só se eu rolar"): quando
 * esta linha aparece na tela, abre a página com mais 30. Também dá para clicar.
 */
export function CarregarAoRolar({ href }: { href: string }) {
  const router = useRouter();
  const ref = useRef<HTMLLIElement>(null);
  const [carregando, comecar] = useTransition();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const olho = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      olho.disconnect();
      comecar(() => router.replace(href, { scroll: false }));
    });
    olho.observe(el);
    return () => olho.disconnect();
  }, [href, router]);
  return (
    <li ref={ref} className="px-3 py-3 text-center text-sm">
      <Link href={href} replace scroll={false} prefetch={false} className="font-bold text-tinta-suave hover:underline">
        {carregando ? "Carregando mais conversas…" : "Carregar mais conversas"}
      </Link>
    </li>
  );
}
