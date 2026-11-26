import Link from "next/link";
import { db } from "@/db";
import { dataParaDia } from "@/lib/agenda-datas";
import { exigirCliente } from "@/lib/cliente/sessao";
import { dashboardCliente, periodoCliente } from "@/lib/cliente/dados";

const PERIODOS: [string, string][] = [
  ["hoje", "Hoje"],
  ["7dias", "7 dias"],
  ["30dias", "30 dias"],
  ["mes", "Este mês"],
];
const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const curto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

/** Relatórios do cliente: indicadores de atendimento no período escolhido (filtro no servidor). */
export default async function RelatoriosCliente({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const c = await exigirCliente();
  const sp = await searchParams;
  const p = periodoCliente(texto(sp.periodo) || "30dias", dataParaDia(new Date()), texto(sp.de), texto(sp.ate));
  const r = await dashboardCliente(await db(), c.clinicaId, p);
  const m = r.metricas;
  const taxa = m.recebidas ? Math.round((m.respondidas / m.recebidas) * 100) : null;
  const max = Math.max(1, ...r.dias.map((d) => d.recebidas));
  const campo = "rounded-full border-2 border-linha bg-superficie px-3 py-1.5 text-sm";
  const cartoes: [string, string, string][] = [
    ["Mensagens recebidas", m.recebidas.toLocaleString("pt-BR"), "de pessoas no seu WhatsApp"],
    ["Respondidas pela IA", m.respondidas.toLocaleString("pt-BR"), taxa === null ? "nenhuma mensagem no período" : `${taxa}% das mensagens`],
    ["Contatos novos", r.contatosNovos.toLocaleString("pt-BR"), "pessoas que falaram pela 1ª vez"],
    ["Passadas para a equipe", m.transferencias.toLocaleString("pt-BR"), "conversas em que alguém da empresa respondeu"],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-titulo text-[22px] font-semibold tracking-tight text-tinta sm:text-2xl">Relatórios</h1>
          <p className="text-sm text-tinta-suave">{p.rotulo}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PERIODOS.map(([v, nome]) => (
            <Link key={v} href={`/relatorios?periodo=${v}`} aria-current={p.nome === v ? "page" : undefined} className="pilula text-sm">
              {nome}
            </Link>
          ))}
          <form method="get" className="flex flex-wrap items-center gap-1.5">
            <input type="hidden" name="periodo" value="personalizado" />
            <input type="date" name="de" defaultValue={p.de} aria-label="De" className={campo} />
            <span className="text-sm text-tinta-suave">até</span>
            <input type="date" name="ate" defaultValue={p.ate} aria-label="Até" className={campo} />
            <button type="submit" className={`${campo} font-bold`}>
              Ver
            </button>
          </form>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cartoes.map(([nome, valor, extra]) => (
          <div key={nome} className="cartao p-5">
            <p className="text-sm font-semibold text-tinta-suave">{nome}</p>
            <p className="mt-2 font-titulo text-3xl font-extrabold tracking-tight tabular-nums">{valor}</p>
            <p className="mt-1 text-xs text-tinta-suave">{extra}</p>
          </div>
        ))}
      </div>

      <section className="cartao p-5 sm:p-6">
        <h2 className="font-titulo text-lg font-extrabold">Mensagens por dia</h2>
        <p className="mb-4 text-sm text-tinta-suave">Passe o dedo ou o mouse numa barra para ver o dia.</p>
        {m.recebidas === 0 ? (
          <p className="text-tinta-suave">Nenhuma mensagem no período.</p>
        ) : (
          <>
            <div className="flex h-44 items-end gap-[3px] border-b border-linha" role="list" aria-label="Mensagens recebidas por dia">
              {r.dias.map((d) => (
                <div key={d.dia} role="listitem" aria-label={`${curto(d.dia)}: ${d.recebidas} mensagens`} className="group relative flex h-full min-w-0 flex-1 items-end">
                  <div className="w-full rounded-t-md bg-acao/85 transition group-hover:bg-acao" style={{ height: d.recebidas ? `${Math.max(3, (d.recebidas / max) * 100)}%` : 0 }} />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-xl bg-tinta px-2 py-1 text-xs font-bold whitespace-nowrap text-papel group-hover:block">
                    {curto(d.dia)}: {d.recebidas} · IA {d.ia}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-xs text-tinta-suave tabular-nums">
              <span>{curto(p.de)}</span>
              <span>{curto(p.ate)}</span>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
