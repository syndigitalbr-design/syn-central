import Link from "next/link";
import { Search, UserRound } from "lucide-react";
import { db } from "@/db";
import { clientesPainel } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { telefone } from "@/lib/formato";
import { CabecalhoTela } from "../ui";

const dia = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit" }) : "—");

/** Clientes (layout SYN): as pessoas que já falaram com a empresa pelo WhatsApp. */
export default async function ClientesCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const busca = typeof sp.busca === "string" ? sp.busca : "";
  const lista = await clientesPainel(await db(), c.clinicaId, busca);
  return (
    <div>
      <CabecalhoTela
        titulo="Clientes"
        subtitulo="Quem já falou com a sua empresa pelo WhatsApp."
        direita={
          <form method="get">
            <label className="flex items-center gap-2 rounded-lg border border-linha bg-[#0b1228] px-3 py-2 text-xs text-tinta-suave">
              <Search className="size-3.5" />
              <input name="busca" defaultValue={busca} placeholder="Buscar por nome ou número..." className="w-48 bg-transparent text-white outline-none placeholder:text-tinta-suave" />
            </label>
          </form>
        }
      />
      <section className="cartao overflow-hidden">
        {lista.length === 0 ? (
          <p className="p-6 text-sm text-tinta-suave">{busca ? "Ninguém encontrado." : "Nenhum cliente ainda."}</p>
        ) : (
          <>
            <div className="hidden grid-cols-[1fr_9rem_7rem_8rem] gap-4 border-b border-linha px-5 py-3 text-[11px] font-semibold tracking-wide text-tinta-suave uppercase md:grid">
              <span>Cliente</span>
              <span>Primeiro contato</span>
              <span className="text-right">Mensagens</span>
              <span className="text-right">Última conversa</span>
            </div>
            <ul className="divide-y divide-linha">
              {lista.map((x) => (
                <li key={x.id}>
                  <Link href={`/conversas/${x.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3 transition hover:bg-white/[0.03] sm:px-5 md:grid-cols-[1fr_9rem_7rem_8rem]">
                    <span className="flex min-w-0 items-center gap-3">
                      {x.foto ? (
                        // eslint-disable-next-line @next/next/no-img-element -- foto pequena do contato
                        <img src={x.foto} alt="" className="size-9 rounded-full object-cover" />
                      ) : (
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#111a36] text-[#60a5fa]">
                          <UserRound className="size-4" />
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold text-white">{x.nome || telefone(x.telefone)}</span>
                        <span className="block text-xs text-tinta-suave">{x.telefone.endsWith("@g.us") ? "Grupo" : telefone(x.telefone)}</span>
                      </span>
                    </span>
                    <span className="hidden text-xs text-[#c5cde3] md:block">{dia(x.criadoEm)}</span>
                    <span className="hidden text-right text-xs text-[#c5cde3] tabular-nums md:block">{x.mensagens}</span>
                    <span className="text-right text-xs text-[#c5cde3]">{dia(x.ultimaEm)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
