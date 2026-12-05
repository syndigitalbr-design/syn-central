import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NICHOS, nichoPorSlug } from "@/lib/site/nichos";
import { PaginaSite } from "../_partes/pagina-site";

/**
 * PÁGINA DE UM NICHO (04/12/2026): syngroup.online/contabilidade, /clinicas… Mesmo layout da principal;
 * título, dores, conversa do topo e exemplo da simulação vêm de src/lib/site/nichos.ts. Endereço que
 * não é nicho dá 404.
 */
export const dynamicParams = false;
export const generateStaticParams = () => NICHOS.map((n) => ({ nicho: n.slug }));

export async function generateMetadata({ params }: { params: Promise<{ nicho: string }> }): Promise<Metadata> {
  const n = nichoPorSlug((await params).nicho);
  if (!n) return {};
  return {
    title: n.tituloPagina,
    description: n.descricao,
    alternates: { canonical: `/${n.slug}` },
    openGraph: { url: `/${n.slug}`, title: n.tituloPagina, description: n.descricao },
    twitter: { title: n.tituloPagina, description: n.descricao },
  };
}

export default async function PaginaNicho({ params }: { params: Promise<{ nicho: string }> }) {
  const n = nichoPorSlug((await params).nicho);
  if (!n) notFound();
  return <PaginaSite nicho={n} />;
}
