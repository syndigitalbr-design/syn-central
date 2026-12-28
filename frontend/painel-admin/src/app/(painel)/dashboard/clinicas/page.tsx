import Link from "next/link";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth/sessao";
import { gerarMensalidades, mesDe } from "@/lib/financeiro";
import { financeiroPorClinica, iaPorCliente } from "@/lib/financeiro-clinica";
import { reais } from "@/lib/formato";
import { nomeStatus } from "@/lib/rotulos";
import { previsaoFinanceira } from "@/lib/previsao";
import { dataBr, SeloSituacao } from "./situacao";

/** Financeiro por clínica (item H da lista A–L): uma linha por clínica; clicar abre o mês a mês. */
export default async function FinanceiroPorClinica() {
  // confere o login aqui também: o layout nem sempre roda de novo (Next.js)
  await exigirAdmin();
  const banco = await db();
  await gerarMensalidades(banco, mesDe(new Date()));
  const { iaUsdPorCliente } = await import("@/lib/ia-dolar");
  const { usd } = await import("@/lib/gasto-ia");
  const [lista, ia, previsao, iaUsd] = await Promise.all([
    financeiroPorClinica(banco),
    iaPorCliente(banco),
    previsaoFinanceira(banco),
    iaUsdPorCliente(banco),
  ]);
  const totalUsd = [...iaUsd.values()].reduce((t, v) => t + v.total, 0);
  // custos fixos do mês (servidor, Claude Pro, ferramentas…: despesas "repete todo mês") divididos entre quem paga
  const pagantes = lista.filter((c) => c.mensalidade > 0).length;
  const rateio = pagantes ? Math.round(previsao.fixasMes / pagantes) : 0;
  const fixos = previsao.itensFixos.filter((i) => i.tipo === "despesa");
  const zero = { hoje: 0, mes: 0, ano: 0, total: 0 };
  const cor = (v: number) => (v < 0 ? "text-falha" : "text-ok");
  const total = lista.reduce(
    (t, c) => ({ pago: t.pago + c.totalPago, ia: t.ia + c.custoIa }),
    { pago: 0, ia: 0 },
  );

  if (lista.length === 0)
    return (
      <p className="cartao px-4 py-6 text-center text-tinta-suave">
        Nenhum cliente cadastrado.
      </p>
    );

  return (
    <div className="space-y-3">
      <p className="text-sm text-tinta-suave">
        A mensalidade de cada mês entra sozinha como “a receber”. Marque como
        paga no mês a mês do cliente (clique no nome). A implantação é paga uma vez só e conta no total pago. Sobrou = total pago menos
        o custo de IA. Lucro no mês = mensalidade menos a IA do mês. A IA aparece em dólar; no lucro ela entra convertida em reais pelo dólar do dia. Verde é
        lucro, vermelho é prejuízo.
      </p>
      <div className="rounded-painel border-2 border-linha bg-superficie-2 p-3 text-sm">
        <p className="font-bold">
          Custos fixos do mês: {reais(previsao.fixasMes)} ÷ {pagantes}{" "}
          {pagantes === 1 ? "cliente que paga" : "clientes que pagam"} ={" "}
          {reais(rateio)} por cliente
        </p>
        <p className="text-tinta-suave">
          {fixos.length
            ? fixos
                .map((i) => `${i.descricao} ${reais(i.centavos)}`)
                .join(" · ")
            : "Nenhuma despesa marcada como “repete todo mês” ainda. Lance o servidor, o Claude Pro e as ferramentas em Lançamentos, com “repete todo mês”."}
        </p>
        <p className="text-tinta-suave">
          “Lucro real no mês” = mensalidade − IA do mês − a parte de cada
          cliente nos custos fixos.
        </p>
      </div>
      {/* 03/12/2026 (pedido do Matheus): um cartão por cliente, para ler descendo a tela, sem arrastar para o lado */}
      <ul className="space-y-3">
        {lista.map((c) => {
          const iaC = ia.get(c.id) ?? zero;
          const iaD = iaUsd.get(c.id) ?? zero;
          const lucroMes = c.mensalidade - iaC.mes;
          const lucroReal = lucroMes - (c.mensalidade ? rateio : 0);
          const numeros: {
            rotulo: string;
            valor: string;
            cor?: string;
            forte?: boolean;
          }[] = [
            { rotulo: "Total pago", valor: reais(c.totalPago) },
            { rotulo: c.implantacao ? (c.implantacao.pagoEm ? "Implantação (paga)" : "Implantação (a receber)") : "Implantação", valor: c.implantacao ? reais(c.implantacao.valor) : "—" },
            // 11/12/2026: a IA em dólar (o lucro continua em reais, com a IA convertida pelo dólar do dia)
            { rotulo: "IA hoje", valor: usd(iaD.hoje) },
            { rotulo: "IA no mês", valor: usd(iaD.mes) },
            { rotulo: "IA no ano", valor: usd(iaD.ano) },
            { rotulo: "IA total", valor: usd(iaD.total) },
            {
              rotulo: "Lucro no mês",
              valor: reais(lucroMes),
              cor: cor(lucroMes),
              forte: true,
            },
            {
              rotulo: "Fixos (parte)",
              valor: c.mensalidade ? reais(rateio) : "—",
            },
            {
              rotulo: "Lucro real no mês",
              valor: reais(lucroReal),
              cor: cor(lucroReal),
              forte: true,
            },
            {
              rotulo: "Sobrou (total)",
              valor: reais(c.sobrou),
              cor: cor(c.sobrou),
              forte: true,
            },
          ];
          return (
            <li key={c.id} className="cartao item-lista p-4">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <Link
                    href={`/dashboard/clinicas/${c.id}`}
                    className="text-lg font-extrabold hover:underline"
                  >
                    {c.nome}
                  </Link>
                  <p className="text-sm text-tinta-suave">
                    {nomeStatus(c.status as never)} · paga desde{" "}
                    {dataBr(c.desde)}
                    {c.mensalidade
                      ? ` · próximo vencimento ${dataBr(c.proximoVencimento)} (dia ${c.vencimentoDia})`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <SeloSituacao situacao={c.situacao} emAtraso={c.emAtraso} />
                  <span className="text-right leading-tight">
                    <span className="block text-xs font-bold text-tinta-suave">
                      Por mês
                    </span>
                    <span className="font-titulo text-xl font-extrabold tabular-nums">
                      {c.mensalidade ? reais(c.mensalidade) : "—"}
                    </span>
                  </span>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {numeros.map((n) => (
                  <div
                    key={n.rotulo}
                    className="rounded-xl bg-superficie-2 px-3 py-2"
                  >
                    <dt className="text-xs font-bold text-tinta-suave">
                      {n.rotulo}
                    </dt>
                    <dd
                      className={`tabular-nums ${n.forte ? "font-extrabold" : "font-semibold"} ${n.cor ?? ""}`}
                    >
                      {n.valor}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>
      <div className="cartao flex flex-wrap items-center gap-x-8 gap-y-2 p-4 font-extrabold">
        <span>Total</span>
        <span>
          <span className="block text-xs font-bold text-tinta-suave">
            Total pago
          </span>
          <span className="tabular-nums">{reais(total.pago)}</span>
        </span>
        <span>
          <span className="block text-xs font-bold text-tinta-suave">
            IA total
          </span>
          <span className="tabular-nums">{usd(totalUsd)}</span>
        </span>
        <span>
          <span className="block text-xs font-bold text-tinta-suave">
            Sobrou (total)
          </span>
          <span className={`tabular-nums ${cor(total.pago - total.ia)}`}>
            {reais(total.pago - total.ia)}
          </span>
        </span>
      </div>
    </div>
  );
}
