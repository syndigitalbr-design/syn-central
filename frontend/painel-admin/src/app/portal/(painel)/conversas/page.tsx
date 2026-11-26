import Link from "next/link";
import { Search } from "lucide-react";
import { db } from "@/db";
import { conversasPainel } from "@/lib/cliente/painel";
import { exigirCliente } from "@/lib/cliente/sessao";
import { CabecalhoTela, FotoContato } from "../ui";
import { SeloStatus } from "./status";

const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const hora = (d: Date) => {
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const dia = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return dia === hoje ? d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : dia.slice(0, 5);
};

/** Conversas (layout SYN): abas Todas / Não lidas / Resolvidas, canal e busca por nome. */
export default async function ConversasCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const filtro = sp.filtro === "nao_lidas" || sp.filtro === "resolvidas" ? sp.filtro : "todas";
  const busca = texto(sp.busca);
  const { lista, totais } = await conversasPainel(await db(), c.clinicaId, filtro, busca);
  const abas: [typeof filtro, string, number][] = [
    ["todas", "Todas", totais.todas],
    ["nao_lidas", "Não lidas", totais.nao_lidas],
    ["resolvidas", "Resolvidas", totais.resolvidas],
  ];
  const link = (f: string) => `/conversas?${new URLSearchParams(Object.entries({ filtro: f === "todas" ? "" : f, busca }).filter(([, v]) => v))}`;

  return (
    <div>
      <CabecalhoTela
        titulo="Conversas"
        subtitulo="Acompanhe e gerencie todos os atendimentos."
        direita={
          <form method="get" className="flex flex-wrap items-center gap-2">
            {filtro !== "todas" && <input type="hidden" name="filtro" value={filtro} />}
            <select name="canal" defaultValue="todos" aria-label="Canal" className="rounded-lg border border-linha bg-superficie px-3 py-2 text-xs text-tinta">
              <option value="todos">Todos os canais</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
            <label className="flex items-center gap-2 rounded-lg border border-linha bg-superficie px-3 py-2 text-xs text-tinta-suave">
              <Search className="size-3.5" />
              <input name="busca" defaultValue={busca} placeholder="Buscar por nome..." className="w-36 bg-transparent text-tinta outline-none placeholder:text-tinta-suave" />
            </label>
          </form>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {abas.map(([f, nome, n]) => (
          <Link
            key={f}
            href={link(f)}
            aria-current={filtro === f ? "page" : undefined}
            className={`rounded-full border px-4 py-2 text-xs font-medium transition ${
              filtro === f ? "border-[#3b82f6] bg-[#2563eb] text-white shadow-[0_6px_18px_-8px_rgb(37_99_235/0.9)]" : "border-linha bg-superficie text-tinta-media hover:text-tinta"
            }`}
          >
            {nome} ({n})
          </Link>
        ))}
      </div>
      <section className="cartao overflow-hidden">
        {lista.length === 0 ? (
          <p className="p-6 text-sm text-tinta-suave">{busca ? "Ninguém com esse nome." : "Nenhuma conversa aqui."}</p>
        ) : (
          <ul className="divide-y divide-linha">
            {lista.map((x) => (
              <li key={x.id}>
                <Link href={`/conversas/${x.id}`} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-realce sm:gap-4 sm:px-5">
                  <FotoContato foto={x.foto} className="size-10" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-tinta">{x.nome || x.telefone.replace(/@.*/, "")}</span>
                    <span className="block truncate text-[12.5px] text-tinta-suave">{x.ultimoTexto}</span>
                  </span>
                  <span className="hidden w-12 shrink-0 text-right text-xs text-tinta-media sm:block">{hora(x.ultimaEm)}</span>
                  <span className="grid w-7 shrink-0 place-items-center">
                    {x.naoLidas > 0 && <span className="grid size-6 place-items-center rounded-full bg-[#2563eb] text-[11px] font-bold text-white">{x.naoLidas > 9 ? "9+" : x.naoLidas}</span>}
                  </span>
                  <span className="hidden w-32 shrink-0 justify-end sm:flex">
                    <SeloStatus status={x.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
