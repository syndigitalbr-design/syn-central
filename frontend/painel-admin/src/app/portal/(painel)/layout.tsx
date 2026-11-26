import Link from "next/link";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { Avatar } from "@/components/avatar";
import { db } from "@/db";
import { primeiroNomeCliente } from "@/lib/cliente/auth";
import { exigirCliente } from "@/lib/cliente/sessao";
import { estiloCliente } from "@/lib/estilo";
import { MenuCliente } from "./menu";

/**
 * Moldura do painel do cliente: barra do topo (empresa, menu, quem está logado) e o conteúdo.
 * O estilo (Cartoon, Profissional, Simples, Suave) é o escolhido no admin para este cliente.
 */
export default async function LayoutPainelCliente({ children }: { children: React.ReactNode }) {
  const c = await exigirCliente();
  const { estilo } = await estiloCliente(await db(), c.clinicaId);
  return (
    <div data-estilo={estilo} className="min-h-dvh">
      {/* o que muda no admin aparece aqui sozinho */}
      <AtualizarSozinho segundos={30} />
      <header className="sticky top-0 z-30 border-b border-linha bg-papel/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-[0.2em] text-acao uppercase">SYN</p>
            <p className="truncate font-titulo text-lg leading-tight font-extrabold">{c.clinicaNome}</p>
          </div>
          <div className="order-3 w-full lg:order-none lg:w-auto lg:flex-1">
            <MenuCliente />
          </div>
          <Link href="/configuracoes" className="ml-auto flex items-center gap-2 rounded-full p-1 pr-3 transition hover:bg-superficie" title="Configurações">
            <Avatar nome={c.nome} foto={c.fotoUrl} tamanho="size-9 text-sm" />
            <span className="hidden text-sm font-semibold sm:block">{primeiroNomeCliente(c.nome)}</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
