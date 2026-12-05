import Link from "next/link";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { gerarMensalidades, mesDe } from "@/lib/financeiro";
import { nomesDasOpcoes } from "@/lib/opcoes";
import { reais } from "@/lib/formato";
import {
  agrupamentoAuto,
  ATALHOS,
  type Agrupamento,
  type Atalho,
  clinicasDoPeriodo,
  dadosPeriodo,
  despesasDoPeriodo,
  hojeBrasilia,
  lerPeriodo,
  periodoAnterior,
  periodoDoAtalho,
  type Ponto,
} from "@/lib/periodo";
import { nomeStatus } from "@/lib/rotulos";
import { lancamentosDoPeriodo, previsaoFinanceira } from "@/lib/previsao";
import { oQueFazerHoje } from "@/lib/crm-hoje";
import { Filtros } from "./filtros";
import { GraficoInterativo } from "./grafico";

const dataBr = (d: string) => d.split("-").reverse().join("/");

/** Mini-gráfico de tendência para os cartões. */
function Tendencia({ valores, tom = "" }: { valores: number[]; tom?: "ok" | "falha" | "" }) {
  if (valores.length < 2) return null;
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const pts = valores
    .map((v, i) => `${((i / (valores.length - 1)) * 100).toFixed(1)},${(26 - ((v - min) / (max - min || 1)) * 22).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="h-7 w-full" aria-hidden>
      <polyline points={pts} fill="none" className={tom === "ok" ? "stroke-ok" : tom === "falha" ? "stroke-falha" : "stroke-secundaria"} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function Variacao({ atual, anterior, menorMelhor = false }: { atual: number; anterior: number; menorMelhor?: boolean }) {
  // 04/12/2026: período anterior zerado não é "novo (antes R$ 0,00)", é "sem histórico"
  if (anterior === 0) return <span className="text-tinta-suave">sem histórico</span>;
  const pct = Math.round(((atual - anterior) / Math.abs(anterior)) * 100);
  if (pct === 0) return <span className="text-tinta-suave">sem mudança</span>;
  const bom = menorMelhor ? pct < 0 : pct > 0;
  return (
    <span className={`font-bold ${bom ? "text-ok" : "text-falha"}`}>
      {pct > 0 ? "▲" : "▼"} {Math.abs(pct)}%
    </span>
  );
}

export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const sp = await searchParams;
  const hoje = hojeBrasilia(new Date());
  const livre = lerPeriodo(sp.de, sp.ate);
  const atalho: Atalho | null = livre
    ? null
    : ATALHOS.some(([k]) => k === sp.atalho)
      ? (sp.atalho as Atalho)
      : "30d";
  const periodo = livre ?? periodoDoAtalho(atalho!, hoje);
  const gUrl = ["dia", "semana", "mes"].includes(String(sp.g)) ? (sp.g as Agrupamento) : "auto";
  const agrupamento: Agrupamento = gUrl === "auto" ? agrupamentoAuto(periodo) : gUrl;
  const anteriorP = periodoAnterior(periodo);

  const banco = await db();
  const nomeCategoria = (await nomesDasOpcoes(banco)).categoria;
  // a mensalidade do mês atual entra sozinha (uma vez por clínica ativa)
  await gerarMensalidades(banco, mesDe(new Date()));

  const [atual, anterior, despesas, clinicas, previsao, itens, fazer] = await Promise.all([
    dadosPeriodo(banco, periodo, agrupamento),
    dadosPeriodo(banco, anteriorP, agrupamento),
    despesasDoPeriodo(banco, periodo),
    clinicasDoPeriodo(banco, periodo),
    previsaoFinanceira(banco),
    lancamentosDoPeriodo(banco, periodo),
    oQueFazerHoje(banco),
  ]);
  const nomeCliente = new Map(clinicas.linhas.map((c) => [c.id, c.nome]));
  const t = atual.totais;
  const a = anterior.totais;
  const serie = (campo: keyof Ponto) => atual.pontos.map((p) => p[campo] as number);
  const maiorDespesa = Math.max(1, ...despesas.map((d) => d.centavos));
  // 03/12/2026: verde = bom, vermelho = ruim (usa --ok/--falha, que seguem a paleta e o tema)
  const tomDe = (at: number, an: number, menorMelhor = false): "ok" | "falha" | "" => {
    if (an === 0) return at > 0 && !menorMelhor ? "ok" : "";
    if (Math.round(((at - an) / Math.abs(an)) * 100) === 0) return ""; // "sem mudança"
    return (menorMelhor ? at < an : at > an) ? "ok" : "falha";
  };
  const saiu = Math.max(0, t.receita - t.lucro);
  const totalBarra = Math.max(1, t.receita + saiu);
  const margem = t.receita > 0 ? Math.round((t.lucro / t.receita) * 100) : null;
  const maiorSobra = Math.max(1, ...clinicas.linhas.map((c) => Math.abs(c.lucro)));

  const cartoes = [
    { nome: "Receita", valor: reais(t.receita), ant: reais(a.receita), at: t.receita, an: a.receita, campo: "receita" as const },
    { nome: "Despesas", valor: reais(t.despesa), ant: reais(a.despesa), at: t.despesa, an: a.despesa, campo: "despesa" as const, menorMelhor: true },
    { nome: t.lucro >= 0 ? "Lucro" : "Prejuízo", valor: reais(Math.abs(t.lucro)), ant: reais(a.lucro), at: t.lucro, an: a.lucro, campo: "lucro" as const },
    { nome: "IA", valor: reais(t.custoIa), ant: reais(a.custoIa), at: t.custoIa, an: a.custoIa, campo: "custoIa" as const, menorMelhor: true },
    { nome: "Mensagens recebidas", valor: t.recebidas.toLocaleString("pt-BR"), ant: a.recebidas.toLocaleString("pt-BR"), at: t.recebidas, an: a.recebidas, campo: "recebidas" as const },
    { nome: "Agendamentos", valor: t.agendamentos.toLocaleString("pt-BR"), ant: a.agendamentos.toLocaleString("pt-BR"), at: t.agendamentos, an: a.agendamentos, campo: "agendamentos" as const },
  ];

  return (
    <div className="space-y-3">
      {/* O que fazer hoje (04/12/2026): cada número abre a lista já filtrada; zerado fica discreto e verde */}
      <section aria-label="O que fazer hoje" className="cartao flex flex-wrap items-center gap-2 p-3">
        <p className="mr-1 font-titulo font-extrabold">O que fazer hoje</p>
        {(
          [
            [fazer.atrasados, "follow-ups atrasados", "/operacao/followups?so=atrasados"],
            [fazer.semProximo, "leads sem próximo passo", "/operacao/followups?so=sem_proximo"],
            [fazer.propostasParadas, "propostas paradas há mais de 7 dias", "/operacao?ver=tabela&parado=proposta"],
          ] as const
        ).map(([n, rotulo, href]) => (
          <Link
            key={rotulo}
            href={href}
            className={`flex items-center gap-2 rounded-full border-2 px-3 py-1 text-sm font-bold ${n ? "border-falha/60 bg-falha/15" : "border-ok/40 bg-ok/10 text-ok opacity-70"}`}
          >
            <span className="font-titulo text-lg tabular-nums">{n}</span> {rotulo}
          </Link>
        ))}
      </section>
      <Filtros atalho={atalho} periodo={periodo} agrupamento={gUrl} />
      <p className="text-sm text-tinta-suave">
        De {dataBr(periodo.de)} a {dataBr(periodo.ate)}, comparando com {dataBr(anteriorP.de)} a {dataBr(anteriorP.ate)}.
      </p>

      {/* resultado do período em destaque (03/12/2026) */}
      <section className={`cartao grid gap-4 border-l-8 p-4 sm:p-5 lg:grid-cols-[1fr_1.6fr] ${t.lucro >= 0 ? "border-l-ok" : "border-l-falha"}`}>
        <div>
          <p className="text-sm font-bold text-tinta-suave">Resultado do período</p>
          <p className={`font-titulo text-4xl font-extrabold tabular-nums sm:text-5xl ${t.lucro >= 0 ? "text-ok" : "text-falha"}`}>
            {t.lucro >= 0 ? "+" : "−"} {reais(Math.abs(t.lucro))}
          </p>
          <p className="mt-1 text-sm">
            <span className={`rounded-full px-2 py-0.5 font-bold ${t.lucro >= 0 ? "bg-ok/15 text-ok" : "bg-falha/15 text-falha"}`}>{t.lucro >= 0 ? "Lucro" : "Prejuízo"}</span>{" "}
            {margem !== null && <span className="text-tinta-suave">margem de {margem}%</span>} · <Variacao atual={t.lucro} anterior={a.lucro} />
          </p>
        </div>
        <div className="space-y-2 self-center">
          <div className="flex h-5 overflow-hidden rounded-full bg-superficie-2" aria-hidden>
            <div className="h-full bg-ok" style={{ width: `${(t.receita / totalBarra) * 100}%` }} />
            <div className="h-full bg-falha" style={{ width: `${(saiu / totalBarra) * 100}%` }} />
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span>
              <span className="mr-1 inline-block size-2.5 rounded-full bg-ok" aria-hidden />
              Entrou <b className="tabular-nums text-ok">{reais(t.receita)}</b>
            </span>
            <span>
              <span className="mr-1 inline-block size-2.5 rounded-full bg-falha" aria-hidden />
              Saiu (despesas + IA) <b className="tabular-nums text-falha">{reais(saiu)}</b>
            </span>
          </div>
        </div>
      </section>

      {/* números principais: a cor diz se melhorou (verde) ou piorou (vermelho) */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {cartoes.map((c) => {
          const tom = tomDe(c.at, c.an, c.menorMelhor);
          return (
            <div key={c.campo} className={`cartao flex flex-col gap-1 border-l-[6px] p-3 ${tom === "ok" ? "border-l-ok" : tom === "falha" ? "border-l-falha" : "border-l-linha-forte"}`}>
              <p className="text-sm font-bold text-tinta-suave">{c.nome}</p>
              <p className={`font-titulo text-lg leading-tight font-extrabold tabular-nums sm:text-2xl ${c.campo === "lucro" ? (t.lucro >= 0 ? "text-ok" : "text-falha") : ""}`}>{c.valor}</p>
              <p className="text-xs">
                <Variacao atual={c.at} anterior={c.an} menorMelhor={c.menorMelhor} />
                {c.an !== 0 && <span className="text-tinta-suave"> (antes {c.ant})</span>}
              </p>
              <Tendencia valores={serie(c.campo)} tom={tom} />
            </div>
          );
        })}
      </div>

      {/* previsão: quanto deve entrar e sair por mês e por ano */}
      <Painel
        faixa="verde"
        titulo="Previsão: mês e ano"
        descricao="Receita = mensalidades dos clientes ativos (+ receitas que repetem todo mês). Custos fixos = despesas marcadas “repete todo mês” em Lançamentos. IA = o gasto do mês no ritmo atual. Ano = mês × 12."
      >
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {(
            [
              ["Receita prevista", previsao.receitaMes, "text-ok"],
              ["Custos fixos", -previsao.fixasMes, "text-falha"],
              ["IA prevista", -previsao.iaMes, "text-falha"],
              [previsao.lucroMes >= 0 ? "Lucro previsto" : "Prejuízo previsto", previsao.lucroMes, previsao.lucroMes >= 0 ? "text-ok" : "text-falha"],
            ] as const
          ).map(([rotulo, v, cor]) => (
            <div key={rotulo} className={`rounded-xl border-2 px-3 py-2 ${cor === "text-ok" ? "border-ok/40 bg-ok/10" : "border-falha/40 bg-falha/10"}`}>
              <p className="text-xs font-bold text-tinta-suave">{rotulo}</p>
              <p className={`font-titulo text-xl font-extrabold tabular-nums ${cor}`}>{reais(Math.abs(v))}<span className="text-sm font-bold text-tinta-suave"> /mês</span></p>
              <p className="text-xs text-tinta-suave tabular-nums">{reais(Math.abs(v) * 12)} por ano</p>
            </div>
          ))}
        </div>
        {previsao.itensFixos.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2 text-sm">
            {previsao.itensFixos.map((i) => (
              <li key={`${i.tipo}${i.descricao}`} className="rounded-full border-2 border-linha px-2.5 py-0.5">
                {i.descricao}: <strong className={i.tipo === "receita" ? "text-ok" : "text-falha"}>{reais(i.centavos)}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-tinta-suave">
            Nenhum custo fixo marcado ainda. Em{" "}
            <Link href="/dashboard/lancamentos" className="font-bold underline-offset-4 hover:underline">
              Lançamentos
            </Link>
            , marque “Repete todo mês” no servidor, nas assinaturas etc.
          </p>
        )}
      </Painel>

      <Painel faixa="amarelo" titulo="Evolução" descricao="Escolha o que ver e o tipo de gráfico. Passe o mouse para ver os valores.">
        <GraficoInterativo atual={atual.pontos} anterior={anterior.pontos} agrupamento={agrupamento} />
      </Painel>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Painel faixa="verde" titulo="Para onde foi o dinheiro" descricao="Despesas do período por tipo.">
          {despesas.length === 0 ? (
            <p className="text-tinta-suave">
              Nenhuma despesa no período.{" "}
              <Link href="/dashboard/lancamentos" className="font-bold underline-offset-4 hover:underline">
                Lançar uma despesa
              </Link>
            </p>
          ) : (
            <ul className="space-y-3">
              {despesas.map((d) => (
                <li key={d.categoria}>
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="font-bold">{nomeCategoria(d.categoria)}</span>
                    <span className="tabular-nums">
                      {reais(d.centavos)}{" "}
                      <span className="text-tinta-suave">({Math.round((d.centavos / t.despesa) * 100)}%)</span>
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-superficie-2">
                    <div
                      className="h-full rounded-full bg-falha/80"
                      style={{ width: `${Math.max(3, (d.centavos / maiorDespesa) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Painel>

        <Painel faixa="roxo" titulo="Clientes no período" descricao="Receita lançada para cada cliente, custo de IA e o que sobrou.">
          <div className="mb-4 flex flex-wrap gap-2 text-sm">
            {(
              [
                ["Ativas", clinicas.contagem.ativa],
                ["Em implantação", clinicas.contagem.implantacao],
                ["Pausadas", clinicas.contagem.pausada],
                ["Novas no período", clinicas.contagem.novas],
              ] as const
            ).map(([rotulo, valor]) => (
              <span key={rotulo} className={`rounded-full border-2 px-3 py-0.5 ${rotulo === "Ativas" || rotulo === "Novas no período" ? "border-ok/50 bg-ok/10" : rotulo === "Pausadas" ? "border-falha/50 bg-falha/10" : "border-atencao/50 bg-atencao/10"}`}>
                <strong className="tabular-nums">{valor}</strong> {rotulo}
              </span>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm tabular-nums">
              <thead className="border-b-2 border-contorno text-tinta-suave">
                <tr>
                  <th className="px-2 py-1.5 font-bold">Cliente</th>
                  <th className="px-2 py-1.5 font-bold">Situação</th>
                  <th className="px-2 py-1.5 text-right font-bold">Receita</th>
                  <th className="px-2 py-1.5 text-right font-bold">IA</th>
                  <th className="px-2 py-1.5 text-right font-bold">Sobrou</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {clinicas.linhas.map((c) => (
                  <tr key={c.id} className="item-lista">
                    <td className="px-2 py-2">
                      <Link href={`/clinicas/${c.id}`} className="font-bold underline-offset-4 hover:underline">
                        {c.nome}
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-tinta-suave">{nomeStatus(c.status)}</td>
                    <td className="px-2 py-2 text-right">{reais(c.receita)}</td>
                    <td className="px-2 py-2 text-right">{reais(c.custoIa)}</td>
                    <td className={`px-2 py-2 text-right font-bold ${c.lucro < 0 ? "text-falha" : "text-ok"}`}>
                      {reais(c.lucro)}
                      <span className="mt-0.5 ml-auto block h-1.5 max-w-24 overflow-hidden rounded-full bg-superficie-2" aria-hidden>
                        <span className={`block h-full ${c.lucro < 0 ? "bg-falha" : "bg-ok"}`} style={{ width: `${(Math.abs(c.lucro) / maiorSobra) * 100}%` }} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Painel>
      </div>

      {/* tudo o que entrou e saiu no período, item a item (como em Lançamentos) */}
      <Painel
        faixa="roxo"
        titulo="Entradas e saídas do período"
        descricao="Item a item. Entrada em verde, saída em vermelho. A IA aparece como uma linha por dia. Para lançar ou apagar, use a aba Lançamentos."
      >
        {itens.length === 0 ? (
          <p className="text-tinta-suave">Nada no período.</p>
        ) : (
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full min-w-[640px] text-left text-sm tabular-nums">
              <thead className="sticky top-0 border-b-2 border-contorno bg-superficie text-tinta-suave">
                <tr>
                  <th className="px-2 py-1.5 font-bold">Data</th>
                  <th className="px-2 py-1.5 font-bold">Tipo</th>
                  <th className="px-2 py-1.5 font-bold">Descrição</th>
                  <th className="px-2 py-1.5 font-bold">Cliente</th>
                  <th className="px-2 py-1.5 text-right font-bold">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {itens.map((l) => (
                  <tr key={l.id} className="item-lista">
                    <td className="px-2 py-1.5">{dataBr(l.data)}</td>
                    <td className="px-2 py-1.5">{nomeCategoria(l.categoria)}</td>
                    <td className="px-2 py-1.5">
                      {l.descricao}
                      {l.recorrente && <span className="ml-1 rounded-full bg-acao/25 px-1.5 text-[11px] font-bold">todo mês</span>}
                      {l.tipo === "receita" && l.automatico && !l.pagoEm && (
                        <span className="ml-1 rounded-full bg-atencao/25 px-1.5 text-[11px] font-bold">a receber</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-tinta-suave">{l.clinicaId ? (nomeCliente.get(l.clinicaId) ?? "—") : "—"}</td>
                    <td className={`px-2 py-1.5 text-right font-bold ${l.tipo === "receita" ? "text-ok" : "text-falha"}`}>
                      {l.tipo === "receita" ? "+" : "−"} {reais(l.centavos)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
    </div>
  );
}
