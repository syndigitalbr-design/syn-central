import Link from "next/link";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_ETAPA } from "@/lib/crm";
import { NOMES_RESULTADO, NOMES_TIPO } from "@/lib/crm-interacoes";
import { periodoPronto, relatorio } from "@/lib/crm-relatorios";
import { dataParaDia } from "@/lib/agenda-datas";
import { reais } from "@/lib/formato";
import { AbasOperacao } from "../abas";

const PERIODOS: [string, string][] = [
  ["semana", "Esta semana"],
  ["mes", "Este mês"],
  ["30dias", "Últimos 30 dias"],
];
const diaCurto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** Operação → Relatórios (etapa 7): números da prospecção num período, no geral ou de uma pessoa. */
export default async function Relatorios({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirAdmin();
  const sp = await searchParams;
  const hoje = dataParaDia(new Date());
  const p = periodoPronto(texto(sp.periodo) || "semana", hoje, texto(sp.de), texto(sp.ate));
  const pessoa = /^[0-9a-f-]{36}$/i.test(texto(sp.pessoa)) ? texto(sp.pessoa) : null;
  const r = await relatorio(await db(), p, pessoa);
  const t = r.totais;
  const link = (extra: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ periodo: p.nome, ...(pessoa ? { pessoa } : {}), ...extra }).filter(([, v]) => v));
    return `/operacao/relatorios?${q}`;
  };
  const maxDia = Math.max(1, ...r.porDia.map((d) => d.n));
  const maxFunil = Math.max(1, ...r.funil.map((f) => f.n));
  const campo = "rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm";
  const tiles: [string, string, string | null][] = [
    ["Contatos feitos", String(t.contatos), "ligações, WhatsApp, e-mails, DMs, reuniões"],
    ["Respostas", String(t.respostas), t.taxaResposta === null ? null : `${t.taxaResposta}% dos contatos`],
    ["Reuniões marcadas", String(t.reunioes), null],
    ["Leads novos", String(t.novos), null],
    ["Fechados", String(t.fechados), t.valorFechadoCentavos ? `${reais(t.valorFechadoCentavos)}/mês` : null],
    ["Perdidos", String(t.perdidos), null],
    ["Ligações", String(t.ligacoes), t.ligacoes ? `${t.atendidas} ${t.atendidas === 1 ? "atendida" : "atendidas"} (${pct(t.atendidas, t.ligacoes)})` : null],
    ["WhatsApp", String(t.whatsapp), t.whatsapp ? `${t.whatsRespondidos} ${t.whatsRespondidos === 1 ? "respondeu" : "responderam"} (${pct(t.whatsRespondidos, t.whatsapp)})` : null],
    ["Sem resposta", String(t.semResposta), "inclui visualizou e não respondeu"],
    ["Números indisponíveis", String(t.numerosInvalidos), "telefone errado ou fora de serviço"],
  ];

  // cores (03/12/2026): verde = bom, vermelho = ruim, e uma cor própria para cada número
  const TOM: Record<string, string> = {
    "Contatos feitos": "#3b82f6",
    Respostas: "var(--ok)",
    "Reuniões marcadas": "#8b5cf6",
    "Leads novos": "#06b6d4",
    Fechados: "var(--ok)",
    Perdidos: "var(--falha)",
    Ligações: "#f59e0b",
    WhatsApp: "#22c55e",
    "Sem resposta": "var(--atencao)",
    "Números indisponíveis": "var(--falha)",
  };
  const CORES_FUNIL = ["#64748b", "#3b82f6", "#06b6d4", "#8b5cf6", "#eab308", "#f97316", "#ec4899"];
  const corFunil = (etapa: string, i: number) => (etapa === "fechado" ? "var(--ok)" : etapa === "perdido" ? "var(--falha)" : CORES_FUNIL[i % CORES_FUNIL.length]);
  const maxMotivo = Math.max(1, ...r.motivosPerda.map((m) => m.n));
  const taxaCor = (a: number, b: number) => (!b ? "" : a / b >= 0.3 ? "text-ok" : a / b >= 0.1 ? "text-atencao" : "text-falha");

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Relatórios: quanto contato foi feito, quantos responderam, reuniões e fechamentos no período." />
      <AbasOperacao atual="/operacao/relatorios" />

      {/* filtros numa linha */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {PERIODOS.map(([v, nome]) => (
          <Link key={v} href={link({ periodo: v })} aria-current={p.nome === v ? "page" : undefined} className="pilula text-sm">
            {nome}
          </Link>
        ))}
        <form method="get" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="periodo" value="personalizado" />
          {pessoa && <input type="hidden" name="pessoa" value={pessoa} />}
          <input type="date" name="de" defaultValue={p.de} aria-label="De" className={campo} />
          <span className="text-sm text-tinta-suave">até</span>
          <input type="date" name="ate" defaultValue={p.ate} aria-label="Até" className={campo} />
          <button type="submit" className={`${campo} font-bold`}>
            Ver
          </button>
        </form>
        <form method="get" className="ml-auto">
          <input type="hidden" name="periodo" value={p.nome} />
          {p.nome === "personalizado" && (
            <>
              <input type="hidden" name="de" value={p.de} />
              <input type="hidden" name="ate" value={p.ate} />
            </>
          )}
          <select name="pessoa" defaultValue={pessoa ?? ""} aria-label="Pessoa" className={campo}>
            <option value="">Todo mundo</option>
            {r.equipe.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
              </option>
            ))}
          </select>
          <button type="submit" className={`${campo} ml-1 font-bold`}>
            Filtrar
          </button>
        </form>
      </div>
      <p className="mb-3 text-sm text-tinta-suave">
        De {diaCurto(p.de)} a {diaCurto(p.ate)}
        {pessoa ? ` · só ${r.equipe.find((a) => a.id === pessoa)?.nome ?? "—"}` : " · todo mundo"}
      </p>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {tiles.map(([nome, valor, sub]) => (
            <div key={nome} className="cartao border-l-[6px] p-3" style={{ borderLeftColor: TOM[nome] }}>
              <p className="flex items-center gap-1.5 text-xs font-bold text-tinta-suave uppercase">
                <span className="size-2.5 rounded-full" style={{ background: TOM[nome] }} aria-hidden />
                {nome}
              </p>
              <p className="font-titulo text-3xl font-extrabold tabular-nums" style={{ color: valor === "0" ? undefined : TOM[nome] }}>
                {valor}
              </p>
              {sub && <p className="text-xs text-tinta-suave">{sub}</p>}
            </div>
          ))}
        </div>

        <Painel titulo="Contatos feitos por dia" descricao="Passe o mouse (ou toque) numa barra para ver o número do dia.">
          {t.contatos === 0 ? (
            <p className="text-tinta-suave">Nenhum contato registrado no período.</p>
          ) : (
            <div>
              <p className="mb-1 text-xs text-tinta-suave tabular-nums">máx. {maxDia}</p>
              <div className="flex h-40 items-end gap-[2px] border-b-2 border-linha" role="list" aria-label="Contatos por dia">
                {r.porDia.map((d) => (
                  <div key={d.dia} role="listitem" className="group relative flex h-full min-w-0 flex-1 items-end" aria-label={`${diaCurto(d.dia)}: ${d.n} contatos`}>
                    <div
                      className="w-full rounded-t-[4px] bg-gradient-to-t from-[#3b82f6] to-[#8b5cf6] transition-opacity group-hover:opacity-80"
                      style={{ height: d.n ? `${Math.max(3, (d.n / maxDia) * 100)}%` : 0 }}
                    />
                    <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-lg border-2 border-contorno bg-superficie px-2 py-0.5 text-xs font-bold whitespace-nowrap shadow-[2px_2px_0_var(--sombra)] group-hover:block">
                      {diaCurto(d.dia)}: {d.n}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-xs text-tinta-suave tabular-nums">
                <span>{diaCurto(p.de)}</span>
                <span>{diaCurto(p.ate)}</span>
              </div>
            </div>
          )}
        </Painel>

        <Painel titulo="Resultado de cada contato" descricao="Cada linha é um jeito de contato; cada coluna, o que aconteceu. Ex.: quantas ligações não foram atendidas, quantos WhatsApp foram visualizados e não respondidos.">
          {r.porCanal.length === 0 ? (
            <p className="text-tinta-suave">Sem contatos no período.</p>
          ) : (
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-tinta-suave">
                    <th className="px-1 py-1 uppercase">Canal</th>
                    {r.resultadosUsados.map((res) => (
                      <th key={res} className="px-1 py-1 text-right font-bold">
                        {res === "sem_resultado" ? "Sem resultado anotado" : NOMES_RESULTADO[res]}
                      </th>
                    ))}
                    <th className="px-1 py-1 text-right uppercase">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-dashed divide-linha tabular-nums">
                  {r.porCanal.map((c) => (
                    <tr key={c.tipo}>
                      <td className="px-1 py-1.5 font-bold">{NOMES_TIPO[c.tipo]}</td>
                      {r.resultadosUsados.map((res) => (
                        <td key={res} className="px-1 py-1.5 text-right">
                          {c.resultados[res] ? (
                            <>
                              {c.resultados[res]} <span className="text-xs text-tinta-suave">{pct(c.resultados[res], c.contatos)}</span>
                            </>
                          ) : (
                            <span className="text-tinta-suave">–</span>
                          )}
                        </td>
                      ))}
                      <td className="px-1 py-1.5 text-right font-bold">{c.contatos}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Painel>

        <div className="grid gap-4 lg:grid-cols-2">
          <Painel titulo="Por canal" descricao="Quantos contatos e quantas respostas em cada canal.">
            {r.porCanal.length === 0 ? (
              <p className="text-tinta-suave">Sem contatos no período.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-tinta-suave uppercase">
                    <th className="py-1">Canal</th>
                    <th className="py-1 text-right">Contatos</th>
                    <th className="py-1 text-right">Respostas</th>
                    <th className="py-1 text-right">Taxa</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-dashed divide-linha tabular-nums">
                  {r.porCanal.map((c) => (
                    <tr key={c.tipo}>
                      <td className="py-1.5 font-bold">{NOMES_TIPO[c.tipo]}</td>
                      <td className="py-1.5 text-right">{c.contatos}</td>
                      <td className="py-1.5 text-right">{c.respostas}</td>
                      <td className={`py-1.5 text-right font-bold ${taxaCor(c.respostas, c.contatos)}`}>{pct(c.respostas, c.contatos)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Painel>

          <Painel titulo="Por pessoa" descricao="Quem fez o quê no período.">
            {r.porPessoa.length === 0 ? (
              <p className="text-tinta-suave">Ninguém registrou contato no período.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-tinta-suave uppercase">
                    <th className="py-1">Pessoa</th>
                    <th className="py-1 text-right">Contatos</th>
                    <th className="py-1 text-right">Respostas</th>
                    <th className="py-1 text-right">Ligações</th>
                    <th className="py-1 text-right">Atendidas</th>
                    <th className="py-1 text-right">Reuniões</th>
                    <th className="py-1 text-right">Fechados</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-dashed divide-linha tabular-nums">
                  {r.porPessoa.map((x) => (
                    <tr key={x.id}>
                      <td className="py-1.5 font-bold">
                        <Link href={link({ pessoa: x.id, ...(p.nome === "personalizado" ? { de: p.de, ate: p.ate } : {}) })} className="hover:underline">
                          {x.nome}
                        </Link>
                      </td>
                      <td className="py-1.5 text-right">{x.contatos}</td>
                      <td className="py-1.5 text-right">{x.respostas}</td>
                      <td className="py-1.5 text-right">{x.ligacoes}</td>
                      <td className="py-1.5 text-right">{x.atendidas}</td>
                      <td className="py-1.5 text-right">{x.reunioes}</td>
                      <td className={`py-1.5 text-right font-bold ${x.fechados ? "text-ok" : ""}`}>{x.fechados}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Painel>

          <Painel titulo="Funil agora" descricao="Quantos leads estão em cada etapa hoje (não depende do período).">
            <ul className="space-y-1.5 text-sm">
              {r.funil.map((f, i) => (
                <li key={f.etapa} className="grid grid-cols-[9.5rem_1fr_2rem] items-center gap-2">
                  <span className="truncate font-bold">{NOMES_ETAPA[f.etapa]}</span>
                  <span className="h-3 overflow-hidden rounded-r-[4px]">
                    <span className="block h-full rounded-r-[4px]" style={{ width: `${(f.n / maxFunil) * 100}%`, background: corFunil(f.etapa, i) }} />
                  </span>
                  <span className="text-right tabular-nums">{f.n}</span>
                </li>
              ))}
            </ul>
          </Painel>

          <Painel titulo="Motivos de perda" descricao="Dos leads perdidos no período (o motivo anotado na ficha).">
            {r.motivosPerda.length === 0 ? (
              <p className="text-tinta-suave">Nenhum lead perdido no período.</p>
            ) : (
              <ul className="divide-y-2 divide-dashed divide-linha text-sm">
                {r.motivosPerda.map((m) => (
                  <li key={m.motivo} className="py-1.5">
                    <span className="flex justify-between gap-3">
                      <span>{m.motivo}</span>
                      <b className="text-falha tabular-nums">{m.n}</b>
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-superficie-2" aria-hidden>
                      <span className="block h-full bg-falha/80" style={{ width: `${(m.n / maxMotivo) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Painel>
        </div>
      </div>
    </>
  );
}
