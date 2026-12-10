import Link from "next/link";
import { ArrowDown, ArrowUp, Inbox, Minus } from "lucide-react";
import { Cabecalho, Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { NOMES_ETAPA } from "@/lib/crm";
import { NOMES_RESULTADO, NOMES_TIPO } from "@/lib/crm-interacoes";
import { NOMES_META, resumoMetas } from "@/lib/crm-metas";
import { periodoPronto, relatorio } from "@/lib/crm-relatorios";
import { triagem } from "@/lib/crm-triagem";
import { dataParaDia, somarDias } from "@/lib/agenda-datas";
import { reais } from "@/lib/formato";
import { AbasOperacao } from "../abas";

const PERIODOS: [string, string][] = [
  ["semana", "Esta semana"],
  ["mes", "Este mês"],
  ["30dias", "Últimos 30 dias"],
];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const diaCurto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const diaSemana = (d: string) => SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()];
const fimDeSemana = (d: string) => [0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay());
const taxa = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const primeiro = (n: string) => n.trim().split(/\s+/)[0];
/** Dias entre duas datas "AAAA-MM-DD" (contando as duas). */
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000) + 1;
/** Um teto "redondo" para o eixo do gráfico (5, 10, 20, 50…). */
const teto = (n: number) => {
  if (n <= 5) return 5;
  const base = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 5, 10].map((m) => m * base).find((v) => v >= n)!;
};
const corTaxa = (t: number | null) => (t === null ? "var(--tinta-suave)" : t >= 30 ? "var(--ok)" : t >= 10 ? "var(--atencao)" : "var(--falha)");

/** Seta comparando com o período anterior do mesmo tamanho. */
function Variacao({ agora, antes }: { agora: number; antes: number }) {
  if (agora === antes) {
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-tinta-suave">
        <Minus className="size-3" aria-hidden /> igual ao período anterior
      </span>
    );
  }
  const subiu = agora > antes;
  const quanto = antes ? `${Math.round(Math.abs((agora - antes) / antes) * 100)}%` : `+${agora}`;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-bold ${subiu ? "text-ok" : "text-falha"}`}>
      {subiu ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
      {quanto} <span className="font-normal text-tinta-suave">vs. período anterior ({antes})</span>
    </span>
  );
}

/** Barrinha horizontal simples (0 a 100%). */
function Barra({ pct, cor, alta = false }: { pct: number; cor: string; alta?: boolean }) {
  return (
    <span className={`block overflow-hidden rounded-full bg-superficie-2 ${alta ? "h-3" : "h-2"}`} aria-hidden>
      <span className="block h-full rounded-full" style={{ width: `${Math.max(pct ? 2 : 0, Math.min(100, pct))}%`, background: cor }} />
    </span>
  );
}

/** Uma linha de "barra + número + %" (canais e nichos). */
function LinhaTaxa({ nome, pct, cor, detalhe, tx }: { nome: string; pct: number; cor: string; detalhe: string; tx: number | null }) {
  return (
    <li className="grid grid-cols-[7rem_1fr_3.5rem] items-center gap-2 text-sm">
      <span className="truncate font-bold" title={nome}>
        {nome}
      </span>
      <span>
        <Barra pct={pct} cor={cor} alta />
        <span className="text-xs text-tinta-suave tabular-nums">{detalhe}</span>
      </span>
      <b className="text-right font-titulo text-lg tabular-nums" style={{ color: corTaxa(tx) }}>
        {tx === null ? "—" : `${tx}%`}
      </b>
    </li>
  );
}

/**
 * Operação → Relatórios (refeito em 09/12/2026, pedido do Matheus: "gráficos feios e faltando coisa").
 * De cima para baixo: o caminho do período (contato → resposta → reunião → fechado, com a % de cada
 * passagem e a comparação com o período anterior), os números de apoio, contatos por dia, metas e o
 * monte da Triagem, o ranking da equipe, canais e nichos que mais respondem, pipeline e motivos de perda.
 */
export default async function Relatorios({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirAdmin();
  const sp = await searchParams;
  const hoje = dataParaDia(new Date());
  const p = periodoPronto(texto(sp.periodo) || "semana", hoje, texto(sp.de), texto(sp.ate));
  const pessoa = /^[0-9a-f-]{36}$/i.test(texto(sp.pessoa)) ? texto(sp.pessoa) : null;
  const tamanho = diasEntre(p.de, p.ate);
  const anterior = { de: somarDias(p.de, -tamanho), ate: somarDias(p.de, -1) };
  const banco = await db();
  const [r, antes, metas, monte] = await Promise.all([relatorio(banco, p, pessoa), relatorio(banco, anterior, pessoa), resumoMetas(banco), triagem(banco)]);
  const t = r.totais;
  const a = antes.totais;
  const nomePessoa = pessoa ? (r.equipe.find((x) => x.id === pessoa)?.nome ?? "—") : null;
  const link = (extra: Record<string, string>) => {
    const base: Record<string, string> = { periodo: p.nome, ...(p.nome === "personalizado" ? { de: p.de, ate: p.ate } : {}), ...(pessoa ? { pessoa } : {}) };
    const q = new URLSearchParams(Object.entries({ ...base, ...extra }).filter(([, v]) => v));
    return `/operacao/relatorios?${q}`;
  };
  const campo = "rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm";

  // o caminho: cada passo e quanto passou do anterior
  const caminho = [
    { nome: "Contatos feitos", n: t.contatos, antes: a.contatos, cor: "#3b82f6", ajuda: `${t.leadsContatados} ${t.leadsContatados === 1 ? "lead diferente" : "leads diferentes"}` },
    { nome: "Responderam", n: t.respostas, antes: a.respostas, cor: "#06b6d4", ajuda: "respondeu, interessado, agendou ou pediu retorno" },
    { nome: "Reuniões marcadas", n: t.reunioes, antes: a.reunioes, cor: "#8b5cf6", ajuda: "contato que terminou em reunião" },
    { nome: "Fechados", n: t.fechados, antes: a.fechados, cor: "var(--ok)", ajuda: t.valorFechadoCentavos ? `${reais(t.valorFechadoCentavos)} por mês` : "clientes novos" },
  ];
  const maxCaminho = Math.max(1, caminho[0].n);

  const apoio: { nome: string; valor: string; sub: string; cor: string }[] = [
    { nome: "Leads novos", valor: String(t.novos), sub: "entraram na base", cor: "#06b6d4" },
    { nome: "Ligações", valor: String(t.ligacoes), sub: t.ligacoes ? `${taxa(t.atendidas, t.ligacoes)}% atendidas` : "nenhuma", cor: "#f59e0b" },
    { nome: "WhatsApp", valor: String(t.whatsapp), sub: t.whatsapp ? `${taxa(t.whatsRespondidos, t.whatsapp)}% responderam` : "nenhum", cor: "#22c55e" },
    { nome: "Sem resposta", valor: String(t.semResposta), sub: "inclui visualizou", cor: "var(--atencao)" },
    { nome: "Nº indisponível", valor: String(t.numerosInvalidos), sub: "telefone errado", cor: "var(--falha)" },
    { nome: "Perdidos", valor: String(t.perdidos), sub: "não vão fechar", cor: "var(--falha)" },
  ];

  // contatos por dia
  const maxDia = teto(Math.max(1, ...r.porDia.map((d) => d.n)));
  const media = r.porDia.length ? Math.round(t.contatos / r.porDia.length) : 0;
  const melhorDia = r.porDia.reduce((m, d) => (d.n > m.n ? d : m), { dia: p.de, n: 0 });
  const passoRotulo = r.porDia.length <= 10 ? 1 : r.porDia.length <= 31 ? 3 : 7;

  const maxPessoa = Math.max(1, ...r.porPessoa.map((x) => x.contatos));
  const ranking = [...r.porPessoa].sort((x, y) => y.fechados - x.fechados || y.reunioes - x.reunioes || y.contatos - x.contatos);
  const canais = [...r.porCanal].sort((x, y) => y.contatos - x.contatos);
  const maxCanal = Math.max(1, ...canais.map((c) => c.contatos));
  const nichos = r.porNicho.slice(0, 8);
  const maxNicho = Math.max(1, ...nichos.map((n) => n.contatos));
  const maxFunil = Math.max(1, ...r.funil.map((f) => f.n));
  const maxMotivo = Math.max(1, ...r.motivosPerda.map((m) => m.n));
  const maxCarga = Math.max(1, ...monte.pessoas.map((x) => x.leads));

  return (
    <>
      <Cabecalho titulo="Operação" descricao="Relatórios: o que a equipe fez no período e o que virou resultado." />
      <AbasOperacao atual="/operacao/relatorios" />

      {/* filtros */}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {PERIODOS.map(([v, nome]) => (
          <Link key={v} href={link({ periodo: v, de: "", ate: "" })} aria-current={p.nome === v ? "page" : undefined} className="pilula text-sm">
            {nome}
          </Link>
        ))}
        <details className="relative">
          <summary className={`${campo} cursor-pointer list-none font-bold ${p.nome === "personalizado" ? "bg-acao" : ""}`}>Escolher datas</summary>
          <form method="get" className="absolute z-20 mt-2 flex flex-wrap items-center gap-2 rounded-2xl border-2 border-contorno bg-superficie p-3 shadow-[4px_4px_0_var(--sombra)]">
            <input type="hidden" name="periodo" value="personalizado" />
            {pessoa && <input type="hidden" name="pessoa" value={pessoa} />}
            <input type="date" name="de" defaultValue={p.de} aria-label="De" className={campo} />
            <span className="text-sm text-tinta-suave">até</span>
            <input type="date" name="ate" defaultValue={p.ate} aria-label="Até" className={campo} />
            <button type="submit" className={`${campo} bg-acao font-bold`}>
              Ver
            </button>
          </form>
        </details>
        <div className="ml-auto flex flex-wrap gap-1.5" role="group" aria-label="De quem">
          <Link href={link({ pessoa: "" })} aria-current={!pessoa ? "page" : undefined} className="pilula text-sm">
            Equipe toda
          </Link>
          {r.equipe.map((x) => (
            <Link key={x.id} href={link({ pessoa: x.id })} aria-current={pessoa === x.id ? "page" : undefined} className="pilula text-sm">
              {primeiro(x.nome)}
            </Link>
          ))}
        </div>
      </div>
      <p className="mb-4 text-sm text-tinta-suave">
        De <b className="text-tinta">{diaCurto(p.de)}</b> a <b className="text-tinta">{diaCurto(p.ate)}</b> ({tamanho} {tamanho === 1 ? "dia" : "dias"}) · {nomePessoa ? `só ${nomePessoa}` : "equipe toda"} · comparando com{" "}
        {diaCurto(anterior.de)} a {diaCurto(anterior.ate)}
      </p>

      <div className="space-y-4">
        {/* 1. O caminho do período */}
        <section className="cartao p-4 sm:p-5">
          <h2 className="font-titulo text-xl font-extrabold">O caminho do período</h2>
          <p className="mb-4 text-sm text-tinta-suave">De cada contato feito, quantos responderam, viraram reunião e fecharam. A % mostra quanto passou de um passo para o outro.</p>
          <ol className="space-y-1">
            {caminho.map((c, i) => {
              const passou = i > 0 ? taxa(c.n, caminho[i - 1].n) : null;
              return (
                <li key={c.nome}>
                  {i > 0 && (
                    <p className="flex items-center gap-2 py-1 pl-2 text-xs text-tinta-suave sm:pl-[11rem]">
                      <ArrowDown className="size-3.5" aria-hidden />
                      <b style={{ color: corTaxa(passou) }}>{passou === null ? "—" : `${passou}%`}</b> passaram para este passo
                    </p>
                  )}
                  <div className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr_14rem]">
                    <div>
                      <p className="text-sm font-bold">{c.nome}</p>
                      <p className="text-xs text-tinta-suave">{c.ajuda}</p>
                    </div>
                    <div className="h-11 overflow-hidden rounded-xl bg-superficie-2">
                      {c.n > 0 ? (
                        <div className="flex h-full items-center rounded-xl px-3" style={{ width: `${Math.max(8, (c.n / maxCaminho) * 100)}%`, background: c.cor }}>
                          <span className="font-titulo text-xl font-extrabold text-white tabular-nums drop-shadow">{c.n}</span>
                        </div>
                      ) : (
                        <span className="flex h-full items-center px-3 text-sm text-tinta-suave">nenhum</span>
                      )}
                    </div>
                    <Variacao agora={c.n} antes={c.antes} />
                  </div>
                </li>
              );
            })}
          </ol>
          {t.contatos > 0 && (
            <p className="mt-4 rounded-xl bg-superficie-2 px-3 py-2 text-sm">
              Em resumo: a cada <b>100 contatos</b>, <b>{taxa(t.respostas, t.contatos)}</b> responderam e <b>{taxa(t.reunioes, t.contatos)}</b> viraram reunião.
              {t.fechados > 0 && (
                <>
                  {" "}
                  Foram <b>{t.fechados}</b> {t.fechados === 1 ? "fechamento" : "fechamentos"}
                  {t.valorFechadoCentavos ? (
                    <>
                      , somando <b className="text-ok">{reais(t.valorFechadoCentavos)}/mês</b>
                    </>
                  ) : null}
                  .
                </>
              )}
            </p>
          )}
        </section>

        {/* 2. números de apoio */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {apoio.map((x) => (
            <div key={x.nome} className="cartao p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-tinta-suave uppercase">
                <span className="size-2.5 rounded-full" style={{ background: x.cor }} aria-hidden />
                {x.nome}
              </p>
              <p className="font-titulo text-3xl font-extrabold tabular-nums">{x.valor}</p>
              <p className="text-xs text-tinta-suave">{x.sub}</p>
            </div>
          ))}
        </div>

        {/* 3. por dia + metas e monte */}
        <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
          <Painel
            titulo="Contatos por dia"
            descricao={t.contatos ? `Média de ${media} por dia · melhor dia: ${diaSemana(melhorDia.dia)} ${diaCurto(melhorDia.dia)} (${melhorDia.n})` : "Nenhum contato no período."}
          >
            {t.contatos > 0 && (
              <div className="grid grid-cols-[2rem_1fr] gap-2">
                <div className="flex h-48 flex-col justify-between text-right text-xs text-tinta-suave tabular-nums" aria-hidden>
                  <span>{maxDia}</span>
                  <span>{maxDia / 2}</span>
                  <span>0</span>
                </div>
                <div>
                  <div className="relative h-48">
                    <div className="absolute inset-0 flex flex-col justify-between" aria-hidden>
                      <span className="border-t border-dashed border-linha" />
                      <span className="border-t border-dashed border-linha" />
                      <span className="border-t-2 border-linha" />
                    </div>
                    {media > 0 && (
                      <div className="absolute inset-x-0 z-10 border-t-2 border-dashed border-[#8b5cf6]" style={{ bottom: `${(media / maxDia) * 100}%` }} aria-hidden>
                        <span className="absolute -top-5 right-0 rounded bg-superficie px-1 text-[10px] font-bold text-[#8b5cf6]">média {media}</span>
                      </div>
                    )}
                    <div className="relative flex h-full items-end gap-[3px]" role="list" aria-label="Contatos por dia">
                      {r.porDia.map((d) => (
                        <div key={d.dia} role="listitem" className="group relative flex h-full min-w-0 flex-1 items-end" aria-label={`${diaSemana(d.dia)} ${diaCurto(d.dia)}: ${d.n} contatos`}>
                          <div
                            className={`w-full rounded-t-md transition-opacity group-hover:opacity-75 ${fimDeSemana(d.dia) ? "bg-[#94a3b8]" : "bg-[#3b82f6]"}`}
                            style={{ height: d.n ? `${Math.max(2, (d.n / maxDia) * 100)}%` : 0 }}
                          />
                          {d.n > 0 && r.porDia.length <= 14 && (
                            <span className="absolute inset-x-0 text-center text-[10px] font-bold tabular-nums" style={{ bottom: `calc(${(d.n / maxDia) * 100}% + 2px)` }}>
                              {d.n}
                            </span>
                          )}
                          <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 hidden -translate-x-1/2 rounded-lg border-2 border-contorno bg-superficie px-2 py-0.5 text-xs font-bold whitespace-nowrap group-hover:block">
                            {diaSemana(d.dia)} {diaCurto(d.dia)}: {d.n}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-1 flex gap-[3px] text-[10px] text-tinta-suave tabular-nums" aria-hidden>
                    {r.porDia.map((d, i) => (
                      <span key={d.dia} className="min-w-0 flex-1 overflow-visible text-center whitespace-nowrap">
                        {i % passoRotulo === 0 ? (r.porDia.length <= 10 ? `${diaSemana(d.dia)} ${d.dia.slice(8)}` : d.dia.slice(8)) : ""}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 flex gap-3 text-xs text-tinta-suave">
                    <span className="flex items-center gap-1">
                      <span className="size-2.5 rounded-sm bg-[#3b82f6]" /> dia útil
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="size-2.5 rounded-sm bg-[#94a3b8]" /> fim de semana
                    </span>
                  </p>
                </div>
              </div>
            )}
          </Painel>

          <div className="space-y-4">
            <Painel titulo="Metas da equipe" descricao="Como estamos hoje e na semana.">
              {metas.length === 0 ? (
                <p className="text-sm text-tinta-suave">
                  Nenhuma meta definida.{" "}
                  <Link href="/operacao/metas" className="font-bold underline">
                    Definir metas
                  </Link>
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {metas.map((m) => {
                    const pc = Math.min(100, Math.round((m.feito / m.alvo) * 100));
                    return (
                      <li key={m.id}>
                        <p className="flex justify-between gap-2 text-sm">
                          <span>
                            <b>{NOMES_META[m.tipo]}</b> <span className="text-tinta-suave">{m.periodo === "dia" ? "hoje" : "na semana"}</span>
                          </span>
                          <span className="tabular-nums">
                            <b>{m.feito}</b>
                            <span className="text-tinta-suave"> / {m.alvo}</span>
                          </span>
                        </p>
                        <Barra pct={pc} cor={pc >= 100 ? "var(--ok)" : pc >= 50 ? "var(--atencao)" : "var(--falha)"} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </Painel>
            <Painel titulo="Monte da Triagem" descricao="Leads trazidos com IA esperando alguém puxar, e quantos cada um tem para prospectar.">
              <Link href="/operacao/prospeccao/triagem" className="mb-3 flex items-center gap-3 rounded-xl border-2 border-contorno bg-superficie-2 px-3 py-2 hover:bg-acao/30">
                <Inbox className="size-6" aria-hidden />
                <span>
                  <b className="font-titulo text-2xl tabular-nums">{monte.total}</b> <span className="text-sm">{monte.total === 1 ? "lead sem dono" : "leads sem dono"}</span>
                </span>
                <span className="ml-auto text-sm font-bold">Abrir →</span>
              </Link>
              <ul className="space-y-1.5">
                {monte.pessoas.map((x) => (
                  <li key={x.id} className="grid grid-cols-[6rem_1fr_2rem] items-center gap-2 text-sm">
                    <span className="truncate font-bold">{primeiro(x.nome)}</span>
                    <Barra pct={(x.leads / maxCarga) * 100} cor="#3b82f6" />
                    <span className="text-right tabular-nums">{x.leads}</span>
                  </li>
                ))}
              </ul>
            </Painel>
          </div>
        </div>

        {/* 4. ranking da equipe */}
        {!pessoa && (
          <Painel titulo="Ranking da equipe" descricao="Quem mais fechou, marcou reunião e fez contato no período. Clique no nome para ver só a pessoa.">
            {ranking.length === 0 ? (
              <p className="text-tinta-suave">Ninguém registrou contato no período.</p>
            ) : (
              <ol className="space-y-3">
                {ranking.map((x, i) => {
                  const tx = taxa(x.respostas, x.contatos);
                  return (
                    <li key={x.id} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[2rem_9rem_1fr_auto]">
                      <span className={`flex size-8 items-center justify-center rounded-full border-2 border-contorno font-titulo text-sm font-extrabold ${i === 0 ? "bg-acao" : "bg-superficie-2"}`}>
                        {i + 1}º
                      </span>
                      <Link href={link({ pessoa: x.id })} className="truncate font-bold hover:underline">
                        {x.nome}
                      </Link>
                      <div>
                        <Barra pct={(x.contatos / maxPessoa) * 100} cor="#3b82f6" alta />
                        <p className="mt-0.5 text-xs text-tinta-suave tabular-nums">
                          {x.contatos} contatos · {x.ligacoes} ligações ({x.atendidas} atendidas) · {x.whatsapp} WhatsApp
                        </p>
                      </div>
                      <div className="flex gap-4 text-center text-xs tabular-nums">
                        <span>
                          <b className="block font-titulo text-lg" style={{ color: corTaxa(tx) }}>
                            {tx === null ? "—" : `${tx}%`}
                          </b>
                          respostas
                        </span>
                        <span>
                          <b className="block font-titulo text-lg text-[#8b5cf6]">{x.reunioes}</b>reuniões
                        </span>
                        <span>
                          <b className={`block font-titulo text-lg ${x.fechados ? "text-ok" : ""}`}>{x.fechados}</b>fechados
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Painel>
        )}

        {/* 5. canais e nichos */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Painel titulo="Qual canal funciona melhor" descricao="Barra = quantos contatos. A % é quantos responderam.">
            {canais.length === 0 ? (
              <p className="text-tinta-suave">Sem contatos no período.</p>
            ) : (
              <ul className="space-y-2.5">
                {canais.map((c) => (
                  <LinhaTaxa
                    key={c.tipo}
                    nome={NOMES_TIPO[c.tipo]}
                    pct={(c.contatos / maxCanal) * 100}
                    cor="#3b82f6"
                    detalhe={`${c.contatos} contatos · ${c.respostas} respostas`}
                    tx={taxa(c.respostas, c.contatos)}
                  />
                ))}
              </ul>
            )}
          </Painel>

          <Painel titulo="Quais nichos respondem mais" descricao="Os ramos com mais contatos no período. A % é quantos responderam.">
            {nichos.length === 0 ? (
              <p className="text-tinta-suave">Sem contatos no período.</p>
            ) : (
              <ul className="space-y-2.5">
                {nichos.map((n) => (
                  <LinhaTaxa
                    key={n.nicho}
                    nome={n.nicho}
                    pct={(n.contatos / maxNicho) * 100}
                    cor="#06b6d4"
                    detalhe={`${n.leads} leads · ${n.respostas} respostas · ${n.reunioes} reuniões`}
                    tx={taxa(n.respostas, n.contatos)}
                  />
                ))}
              </ul>
            )}
          </Painel>
        </div>

        {/* 6. pipeline e perdas */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Painel titulo="Pipeline agora" descricao="Quantos leads estão em cada etapa hoje (não depende do período).">
            <ul className="space-y-1.5 text-sm">
              {r.funil.map((f) => (
                <li key={f.etapa} className="grid grid-cols-[9.5rem_1fr_2.5rem] items-center gap-2">
                  <span className="truncate font-bold">{NOMES_ETAPA[f.etapa]}</span>
                  <Barra pct={(f.n / maxFunil) * 100} cor={f.etapa === "fechado" ? "var(--ok)" : f.etapa === "perdido" ? "var(--falha)" : "#8b5cf6"} alta />
                  <span className="text-right font-bold tabular-nums">{f.n}</span>
                </li>
              ))}
            </ul>
          </Painel>

          <Painel titulo="Por que perdemos" descricao="Motivo anotado na ficha dos leads perdidos no período.">
            {r.motivosPerda.length === 0 ? (
              <p className="text-tinta-suave">Nenhum lead perdido no período.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {r.motivosPerda.map((m) => (
                  <li key={m.motivo}>
                    <span className="flex justify-between gap-3">
                      <span>{m.motivo}</span>
                      <b className="text-falha tabular-nums">{m.n}</b>
                    </span>
                    <Barra pct={(m.n / maxMotivo) * 100} cor="var(--falha)" />
                  </li>
                ))}
              </ul>
            )}
          </Painel>
        </div>

        {/* detalhe, fechado por padrão */}
        {r.porCanal.length > 0 && (
          <details className="cartao p-4">
            <summary className="cursor-pointer font-bold">Ver o detalhe: o que aconteceu em cada contato (por canal)</summary>
            <div className="-mx-1 mt-3 overflow-x-auto">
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
                              {c.resultados[res]} <span className="text-xs text-tinta-suave">{taxa(c.resultados[res], c.contatos)}%</span>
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
          </details>
        )}
      </div>
    </>
  );
}
