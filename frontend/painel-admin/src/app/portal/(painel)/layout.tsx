import { LogOut } from "lucide-react";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { exigirCliente } from "@/lib/cliente/sessao";
import { primeiroNomeCliente } from "@/lib/cliente/auth";
import { sairDoPainelCliente } from "../entrar/acoes";
import { MenuCliente } from "./menu";

/** Moldura do painel do cliente: barra do topo (marca, menu, quem está logado) e o conteúdo. */
export default async function LayoutPainelCliente({ children }: { children: React.ReactNode }) {
  const c = await exigirCliente();
  const inicial = (primeiroNomeCliente(c.nome)[0] ?? "?").toUpperCase();
  return (
    <>
      {/* o que muda no admin aparece aqui sozinho */}
      <AtualizarSozinho segundos={30} />
      <header className="sticky top-0 z-30 border-b border-p-linha bg-p-fundo/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-[0.2em] text-p-destaque uppercase">SYN</p>
            <p className="truncate text-lg leading-tight font-extrabold">{c.clinicaNome}</p>
          </div>
          <div className="order-3 w-full sm:order-none sm:w-auto sm:flex-1">
            <MenuCliente />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span aria-hidden className="grid size-9 place-items-center rounded-full bg-p-destaque-suave text-sm font-bold text-p-marca">
              {inicial}
            </span>
            <span className="hidden text-sm font-semibold sm:block">{primeiroNomeCliente(c.nome)}</span>
            <form action={sairDoPainelCliente}>
              <button type="submit" className="rounded-full p-2 text-p-suave transition hover:bg-white hover:text-p-tinta" aria-label="Sair" title="Sair">
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </>
  );
}
