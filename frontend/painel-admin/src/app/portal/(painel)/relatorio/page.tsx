import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { db } from "@/db";
import { dataParaDia } from "@/lib/agenda-datas";
import { exigirCliente } from "@/lib/cliente/sessao";
import { relatorioMes } from "@/lib/cliente/dados";

const nomeMes = (mes: string) => new Date(`${mes}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const mover = (mes: string, n: number) => {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
};

/** Relatório do mês: mensagens, respostas da IA, contatos novos e mensagens por dia. */
export default async function RelatorioCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const atual = dataParaDia(new Date()).slice(0, 7);
  const mes = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) && sp.mes <= atual ? sp.mes : atual;
  const r = await relatorioMes(await db(), c.clinicaId, mes);
  const m = r.metricas;
  const taxa = m.recebidas ? Math.round((m.respondidas / m.recebidas) * 100) : null;
  const max = Math.max(1, ...r.dias.map((d) => d.recebidas));
  const cartoes: [string, string, string][] = [
    ["Mensagens recebidas", m.recebidas.toLocaleString("pt-BR"), "de pessoas no seu WhatsApp"],
    ["Respondidas pela IA", m.respondidas.toLocaleString("pt-BR"), taxa === null ? "—" : `${taxa}% das mensagens`],
    ["Contatos novos", r.contatosNovos.toLocaleString("pt-BR"), "pessoas que falaram pela 1ª vez"],
    ["Passadas para a equipe", m.transferencias.toLocaleString("pt-BR"), "conversas em que alguém da empresa respondeu"],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">Relatório</h1>
        <div className="flex items-center gap-1 rounded-full bg-white p-1 shadow-[inset_0_0_0_1px_var(--p-linha)]">
          <Link href={`/relatorio?mes=${mover(mes, -1)}`} className="rounded-full p-2 hover:bg-p-fundo" aria-label="Mês anterior">
            <ChevronLeft className="size-4" />
          </Link>
          <span className="min-w-36 text-center text-sm font-bold first-letter:uppercase">{nomeMes(mes)}</span>
          {mes < atual ? (
            <Link href={`/relatorio?mes=${mover(mes, 1)}`} className="rounded-full p-2 hover:bg-p-fundo" aria-label="Próximo mês">
              <ChevronRight className="size-4" />
            </Link>
          ) : (
            <span className="p-2 opacity-30">
              <ChevronRight className="size-4" />
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cartoes.map(([nome, valor, extra]) => (
          <div key={nome} className="p-cartao p-5">
            <p className="text-sm font-semibold text-p-suave">{nome}</p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums">{valor}</p>
            <p className="mt-1 text-xs text-p-suave">{extra}</p>
          </div>
        ))}
      </div>

      <section className="p-cartao p-5 sm:p-6">
        <h2 className="text-lg font-extrabold">Mensagens por dia</h2>
        <p className="mb-4 text-sm text-p-suave">Passe o dedo ou o mouse numa barra para ver o dia.</p>
        <div className="flex h-44 items-end gap-[3px] border-b border-p-linha" role="list" aria-label="Mensagens recebidas por dia">
          {r.dias.map((d) => (
            <div key={d.dia} role="listitem" aria-label={`${d.dia.slice(8)}/${d.dia.slice(5, 7)}: ${d.recebidas} mensagens`} className="group relative flex h-full min-w-0 flex-1 items-end">
              <div className="w-full rounded-t-md bg-p-marca/85 transition group-hover:bg-p-destaque" style={{ height: d.recebidas ? `${Math.max(3, (d.recebidas / max) * 100)}%` : 0 }} />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-xl bg-p-tinta px-2 py-1 text-xs font-bold whitespace-nowrap text-white group-hover:block">
                {d.dia.slice(8)}/{d.dia.slice(5, 7)}: {d.recebidas} · IA {d.ia}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-p-suave tabular-nums">
          <span>01</span>
          <span>{r.dias.at(-1)?.dia.slice(8)}</span>
        </div>
      </section>
    </div>
  );
}
