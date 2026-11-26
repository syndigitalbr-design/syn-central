import { redirect } from "next/navigation";
import { ArrowRight, LogOut, Search, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { clinicasParaAdminPainel } from "@/lib/cliente/admin-painel";
import { adminPainelAtual } from "@/lib/cliente/sessao";
import { sairDoPainelCliente, verClienteComoAdmin } from "../entrar/acoes";
import { LogoSyn } from "../(painel)/ui";

/**
 * Administrador do painel do cliente (26/11/2026): escolhe qual cliente ver. Depois o painel
 * mostra tudo como aquele cliente vê, com a faixa "Modo administrador · Trocar cliente".
 */
export default async function EscolherCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const adm = await adminPainelAtual();
  if (!adm) redirect("/entrar");
  const sp = await searchParams;
  const busca = typeof sp.busca === "string" ? sp.busca.trim() : "";
  const todas = await clinicasParaAdminPainel(await db());
  const lista = busca ? todas.filter((c) => c.nome.toLowerCase().includes(busca.toLowerCase())) : todas;
  return (
    <main data-estilo="syn" className="min-h-dvh bg-papel px-4 py-10 text-tinta">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between gap-4">
          <LogoSyn tamanho="text-[34px]" />
          <form action={sairDoPainelCliente}>
            <button type="submit" className="inline-flex items-center gap-2 text-sm font-semibold text-[#f87171] hover:underline">
              <LogOut className="size-4" /> Sair
            </button>
          </form>
        </div>
        <p className="mt-8 inline-flex items-center gap-2 rounded-full border border-[#3b82f6]/50 bg-[#1d4ed8]/15 px-3 py-1 text-xs font-semibold text-[#bfd3ff]">
          <ShieldCheck className="size-3.5" /> Modo administrador · {adm.nome}
        </p>
        <h1 className="mt-3 font-titulo text-[28px] font-semibold text-white">Qual cliente você quer ver?</h1>
        <p className="mt-1 text-sm text-tinta-suave">O painel abre exatamente como o cliente vê. Dá para trocar a qualquer momento.</p>
        <form method="get" className="mt-6">
          <label className="flex items-center gap-2 rounded-xl border border-linha bg-[#0b1228] px-3 py-2.5 text-sm text-tinta-suave">
            <Search className="size-4" />
            <input name="busca" defaultValue={busca} placeholder="Buscar cliente..." className="w-full bg-transparent text-white outline-none placeholder:text-tinta-suave" />
          </label>
        </form>
        <ul className="cartao mt-4 divide-y divide-linha overflow-hidden">
          {lista.length === 0 && <li className="p-5 text-sm text-tinta-suave">{busca ? "Nenhum cliente com esse nome." : "Nenhum cliente cadastrado."}</li>}
          {lista.map((c) => (
            <li key={c.id}>
              <form action={verClienteComoAdmin.bind(null, c.id)}>
                <button type="submit" className={`flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-white/[0.04] ${adm.clinicaId === c.id ? "bg-[#1d4ed8]/15" : ""}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-white">{c.nome}</span>
                    <span className="block text-xs text-tinta-suave capitalize">{c.nicho}</span>
                  </span>
                  {adm.clinicaId === c.id && <span className="text-xs text-[#93c5fd]">vendo agora</span>}
                  <ArrowRight className="size-4 text-[#60a5fa]" />
                </button>
              </form>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
