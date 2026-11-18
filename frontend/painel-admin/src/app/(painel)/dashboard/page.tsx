import Link from "next/link";
import { Painel } from "@/components/ui";
import { db } from "@/db";
import {
  atendimentoGeral,
  despesasPorCategoria,
  gerarMensalidades,
  mesDe,
  NOMES_CATEGORIA,
  resumoClinicas,
  serieMensal,
  somarMeses,
} from "@/lib/financeiro";
import { mesLongo, reais } from "@/lib/formato";
import { nomeStatus } from "@/lib/rotulos";
import { GraficoLucro } from "./grafico-lucro";
import { mesDaUrl, SeletorMes } from "./mes";

/** Variação contra o mês anterior, em texto. */
function variacao(atual: number, anterior: number, mesAnterior: string) {
  if (anterior === 0) return atual === 0 ? "igual ao mês anterior" : `sem dados em ${mesLongo(mesAnterior).split(" ")[0]}`;
  const pct = Math.round(((atual - anterior) / Math.abs(anterior)) * 100);
  if (pct === 0) return "igual ao mês anterior";
  return `${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}% contra ${mesLongo(mesAnterior).split(" ")[0]}`;
}

export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  const { mes: mesParam } = await searchParams;
  const mes = mesDaUrl(mesParam);
  const banco = await db();
  // a mensalidade do mês atual entra sozinha (uma vez por clínica ativa)
  if (mes === mesDe(new Date())) await gerarMensalidades(banco, mes);

  const [serie, categorias, clinicas, atendimento] = await Promise.all([
    serieMensal(banco, mes, 12),
    despesasPorCategoria(banco, mes),
    resumoClinicas(banco, mes),
    atendimentoGeral(banco, mes),
  ]);
  const agora = serie[serie.length - 1];
  const antes = serie[serie.length - 2];
  const mesAnterior = somarMeses(mes, -1);
  const maiorCategoria = Math.max(1, ...categorias.map((c) => c.centavos));

  const cartoesDinheiro = [
    { rotulo: "Receita", valor: agora.receita, anterior: antes.receita, cor: "" },
    { rotulo: "Despesas", valor: agora.despesa, anterior: antes.despesa, cor: "" },
    {
      rotulo: agora.lucro >= 0 ? "Lucro" : "Prejuízo",
      valor: agora.lucro,
      anterior: antes.lucro,
      cor: agora.lucro >= 0 ? "bg-secundaria/35" : "bg-falha/25",
    },
  ];

  return (
    <div className="space-y-7">
      <SeletorMes mes={mes} caminho="/dashboard" />

      {/* Dinheiro do mês */}
      <section aria-labelledby="t-dinheiro" className="space-y-4">
        <h2 id="t-dinheiro" className="text-2xl font-extrabold">Dinheiro do mês</h2>
        <div className="grid gap-5 sm:grid-cols-3">
          {cartoesDinheiro.map((c) => (
            <div key={c.rotulo} className={`cartao p-5 ${c.cor}`}>
              <p className="font-bold text-tinta-suave">{c.rotulo}</p>
              <p className="mt-1 font-titulo text-4xl font-extrabold tabular-nums">{reais(Math.abs(c.valor))}</p>
              <p className="mt-1 text-sm text-tinta-suave">{variacao(c.valor, c.anterior, mesAnterior)}</p>
            </div>
          ))}
        </div>
        {agora.custoIa > 0 && (
          <p className="text-sm text-tinta-suave">
            As despesas incluem {reais(agora.custoIa)} de IA, somados automaticamente a partir do uso de cada clínica.
          </p>
        )}
        <Painel titulo="Lucro nos últimos 12 meses" descricao="Verde para cima é lucro, vermelho para baixo é prejuízo.">
          <GraficoLucro serie={serie} mesAtual={mes} />
        </Painel>
      </section>

      <div className="grid gap-7 lg:grid-cols-2">
        {/* Despesas por tipo */}
        <Painel titulo="Para onde foi o dinheiro" descricao={`Despesas de ${mesLongo(mes)} por tipo.`}>
          {categorias.length === 0 ? (
            <p className="text-tinta-suave">
              Nenhuma despesa neste mês.{" "}
              <Link href={`/dashboard/lancamentos?mes=${mes}`} className="font-bold underline-offset-4 hover:underline">
                Lançar uma despesa
              </Link>
            </p>
          ) : (
            <ul className="space-y-3">
              {categorias.map((c) => (
                <li key={c.categoria}>
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="font-bold">{NOMES_CATEGORIA[c.categoria] ?? c.categoria}</span>
                    <span className="tabular-nums">{reais(c.centavos)}</span>
                  </div>
                  <div className="h-4 rounded-full bg-superficie-2">
                    <div
                      className="h-full rounded-full border-2 border-contorno bg-grafico-barra"
                      style={{ width: `${Math.max(4, (c.centavos / maiorCategoria) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Painel>

        {/* Atendimento */}
        <Painel titulo="Atendimento" descricao={`Todas as clínicas juntas em ${mesLongo(mes)}.`}>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            {(
              [
                ["Mensagens recebidas", atendimento.recebidas],
                ["Respondidas pela IA", atendimento.respondidas],
                ["Novos interessados", atendimento.leads],
                ["Agendamentos", atendimento.agendamentos],
                ["Passaram para humano", atendimento.transferencias],
              ] as const
            ).map(([rotulo, valor]) => (
              <div key={rotulo}>
                <dt className="text-sm font-bold text-tinta-suave">{rotulo}</dt>
                <dd className="font-titulo text-3xl font-extrabold tabular-nums">{valor}</dd>
              </div>
            ))}
          </dl>
        </Painel>
      </div>

      {/* Clínicas */}
      <Painel
        titulo="Clínicas"
        descricao="Quanto cada clínica paga e quanto custa de IA no mês. Clínica que não está ativa não conta como receita."
      >
        <div className="mb-5 flex flex-wrap gap-3">
          {(
            [
              ["Ativas", clinicas.contagem.ativa, "bg-secundaria/35"],
              ["Em implantação", clinicas.contagem.implantacao, "bg-acao/35"],
              ["Pausadas", clinicas.contagem.pausada, "bg-superficie-2"],
              ["Novas no mês", clinicas.contagem.novasNoMes, "bg-superficie-2"],
            ] as const
          ).map(([rotulo, valor, cor]) => (
            <div key={rotulo} className={`rounded-2xl border-2 border-contorno px-4 py-2 ${cor}`}>
              <span className="font-titulo text-2xl font-extrabold tabular-nums">{valor}</span>{" "}
              <span className="text-sm font-bold">{rotulo}</span>
            </div>
          ))}
        </div>
        {clinicas.clinicas.length === 0 ? (
          <p className="text-tinta-suave">Nenhuma clínica cadastrada.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left tabular-nums">
              <thead className="border-b-2 border-contorno text-sm text-tinta-suave">
                <tr>
                  <th className="px-2 py-2 font-bold">Clínica</th>
                  <th className="px-2 py-2 font-bold">Situação</th>
                  <th className="px-2 py-2 text-right font-bold">Mensalidade</th>
                  <th className="px-2 py-2 text-right font-bold">Custo de IA</th>
                  <th className="px-2 py-2 text-right font-bold">Lucro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {clinicas.clinicas.map((c) => (
                  <tr key={c.id} className="item-lista">
                    <td className="px-2 py-2.5">
                      <Link href={`/clinicas/${c.id}`} className="font-bold underline-offset-4 hover:underline">
                        {c.nome}
                      </Link>
                    </td>
                    <td className="px-2 py-2.5 text-tinta-suave">{nomeStatus(c.status)}</td>
                    <td className="px-2 py-2.5 text-right">{reais(c.mensalidade)}</td>
                    <td className="px-2 py-2.5 text-right">{reais(c.custoIa)}</td>
                    <td className={`px-2 py-2.5 text-right font-bold ${c.lucro < 0 ? "text-falha" : ""}`}>
                      {reais(c.lucro)}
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
