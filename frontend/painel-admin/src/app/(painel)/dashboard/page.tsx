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
import { Filtros } from "./filtros";
import { GraficoInterativo } from "./grafico";

const dataBr = (d: string) => d.split("-").reverse().join("/");

/** Mini-gráfico de tendência para os cartões. */
function Tendencia({ valores }: { valores: number[] }) {
  if (valores.length < 2) return null;
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const pts = valores
    .map((v, i) => `${((i / (valores.length - 1)) * 100).toFixed(1)},${(26 - ((v - min) / (max - min || 1)) * 22).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="h-7 w-full" aria-hidden>
      <polyline points={pts} fill="none" className="stroke-secundaria" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function Variacao({ atual, anterior, menorMelhor = false }: { atual: number; anterior: number; menorMelhor?: boolean }) {
  if (anterior === 0) return <span className="text-tinta-suave">novo</span>;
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

  const [atual, anterior, despesas, clinicas, previsao, itens] = await Promise.all([
    dadosPeriodo(banco, periodo, agrupamento),
    dadosPeriodo(banco, anteriorP, agrupamento),
    despesasDoPeriodo(banco, periodo),
    clinicasDoPeriodo(banco, periodo),
    previsaoFinanceira(banco),
    lancamentosDoPeriodo(banco, periodo),
  ]);
  const nomeCliente = new Map(clinicas.linhas.map((c) => [c.id, c.nome]));
  const t = atual.totais;
  const a = anterior.totais;
  const serie = (campo: keyof Ponto) => atual.pontos.map((p) => p[campo] as number);
  const maiorDespesa = Math.max(1, ...despesas.map((d) => d.centavos));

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
      <Filtros atalho={atalho} periodo={periodo} agrupamento={gUrl} />
      <p className="text-sm text-tinta-suave">
        De {dataBr(periodo.de)} a {dataBr(periodo.ate)}, comparando com {dataBr(anteriorP.de)} a {dataBr(anteriorP.ate)}.
      </p>

      {/* números principais */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {cartoes.map((c, i) => (
          <div key={c.campo} className={`cartao flex flex-col gap-1 border-t-[6px] p-3 ${["border-t-secundaria", "border-t-acao", "border-t-secundaria", "border-t-acao", "border-t-[#9d8cf0]", "border-t-acao"][i]}`}>
            <p className="text-sm font-bold text-tinta-suave">{c.nome}</p>
            <p
              className={`font-titulo text-lg leading-tight font-extrabold tabular-nums sm:text-2xl ${c.campo === "lucro" ? (t.lucro >= 0 ? "text-ok" : "text-falha") : ""}`}
            >
              {c.valor}
            </p>
            <p className="text-xs">
              <Variacao atual={c.at} anterior={c.an} menorMelhor={c.menorMelhor} />{" "}
              <span className="text-tinta-suave">(antes {c.ant})</span>
            </p>
            <Tendencia valores={serie(c.campo)} />
          </div>
        ))}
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
            <div key={rotulo} className="rounded-xl border-2 border-linha bg-superficie-2/50 px-3 py-2">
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
                      className="h-full rounded-full bg-grafico-barra"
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
              <span key={rotulo} className="rounded-full border-2 border-contorno bg-superficie-2 px-3 py-0.5">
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
                    <td className={`px-2 py-2 text-right font-bold ${c.lucro < 0 ? "text-falha" : "text-ok"}`}>{reais(c.lucro)}</td>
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
